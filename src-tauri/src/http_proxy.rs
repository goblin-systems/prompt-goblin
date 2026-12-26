use std::collections::HashMap;
use std::net::IpAddr;

use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct HttpProxyRequest {
    pub url: String,
    pub method: String,
    pub headers: HashMap<String, String>,
    pub body: Option<String>,
}

#[derive(Serialize)]
pub struct HttpProxyResponse {
    pub status: u16,
    pub body: String,
}

/// Hosts this proxy is allowed to reach. The command is callable from the
/// webview, so without this list any injected script could turn it into an
/// open exfiltration/SSRF channel (arbitrary URL, headers, and body echoed
/// back). Everything not listed must be a loopback/private-network address.
const ALLOWED_HOSTS: [&str; 4] = [
    "api.openai.com",
    "auth.openai.com",
    "chatgpt.com",
    "generativelanguage.googleapis.com",
];

fn is_private_or_loopback(host: &str) -> bool {
    if host.eq_ignore_ascii_case("localhost") {
        return true;
    }
    let bare = host.trim_start_matches('[').trim_end_matches(']');
    match bare.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        Ok(IpAddr::V6(ip)) => ip.is_loopback(),
        Err(_) => false,
    }
}

fn host_from_url(url: &str) -> Option<&str> {
    let rest = url.split_once("://")?.1;
    let authority = rest.split(['/', '?', '#']).next()?;
    // Strip any userinfo so `https://api.openai.com@evil.example` can't spoof the host.
    let authority = authority.rsplit_once('@').map_or(authority, |(_, h)| h);
    // Keep bracketed IPv6 intact; otherwise strip the port.
    if authority.starts_with('[') {
        Some(
            authority
                .split_once(']')
                .map_or(authority, |(h, _)| &authority[..h.len() + 1]),
        )
    } else {
        Some(authority.split(':').next().unwrap_or(authority))
    }
}

fn ensure_url_allowed(url: &str) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http(s) URLs are allowed".to_string());
    }
    let host = host_from_url(url).ok_or_else(|| "Could not parse request host".to_string())?;
    let allowed = ALLOWED_HOSTS
        .iter()
        .any(|candidate| host.eq_ignore_ascii_case(candidate))
        || is_private_or_loopback(host);
    if allowed {
        Ok(())
    } else {
        Err(format!(
            "Blocked request to disallowed host '{host}'. Allowed: configured cloud providers and local/private-network servers."
        ))
    }
}

#[tauri::command]
pub fn http_fetch(request: HttpProxyRequest) -> Result<HttpProxyResponse, String> {
    ensure_url_allowed(&request.url)?;
    let method = request.method.to_uppercase();

    // Build an agent that treats all status codes as success (no Error::StatusCode).
    // This lets us return 4xx/5xx response bodies to the frontend for error handling.
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .build()
        .into();

    // ureq v3 distinguishes WithBody vs WithoutBody request builders at the type level,
    // so we must branch accordingly. POST, PUT, and PATCH accept bodies; everything else doesn't.
    let needs_body = matches!(method.as_str(), "POST" | "PUT" | "PATCH");

    if needs_body {
        let mut builder = match method.as_str() {
            "POST" => agent.post(&request.url),
            "PUT" => agent.put(&request.url),
            "PATCH" => agent.patch(&request.url),
            _ => unreachable!(),
        };
        for (key, value) in &request.headers {
            builder = builder.header(key.as_str(), value.as_str());
        }
        let result = if let Some(body) = &request.body {
            // Only set a default Content-Type if the frontend didn't already provide one,
            // to avoid duplicate Content-Type headers which some backends reject.
            if !request
                .headers
                .keys()
                .any(|k| k.eq_ignore_ascii_case("content-type"))
            {
                builder = builder.content_type("application/json");
            }
            builder.send(body.as_bytes())
        } else {
            builder.send_empty()
        };
        match result {
            Ok(mut resp) => {
                let status = resp.status().as_u16();
                let body = resp
                    .body_mut()
                    .read_to_string()
                    .map_err(|e| format!("Failed to read response body: {}", e))?;
                Ok(HttpProxyResponse { status, body })
            }
            Err(e) => Err(format!("HTTP request failed: {}", e)),
        }
    } else {
        let mut builder = match method.as_str() {
            "GET" => agent.get(&request.url),
            "DELETE" => agent.delete(&request.url),
            "HEAD" => agent.head(&request.url),
            _ => return Err(format!("Unsupported HTTP method: {}", method)),
        };
        for (key, value) in &request.headers {
            builder = builder.header(key.as_str(), value.as_str());
        }
        match builder.call() {
            Ok(mut resp) => {
                let status = resp.status().as_u16();
                let body = resp
                    .body_mut()
                    .read_to_string()
                    .map_err(|e| format!("Failed to read response body: {}", e))?;
                Ok(HttpProxyResponse { status, body })
            }
            Err(e) => Err(format!("HTTP request failed: {}", e)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ensure_url_allowed;

    #[test]
    fn allows_known_cloud_hosts() {
        assert!(ensure_url_allowed("https://api.openai.com/v1/models").is_ok());
        assert!(ensure_url_allowed("https://auth.openai.com/oauth/token").is_ok());
        assert!(ensure_url_allowed("https://chatgpt.com/backend-api/wham/models").is_ok());
        assert!(ensure_url_allowed(
            "https://generativelanguage.googleapis.com/v1beta/models/x:generateContent"
        )
        .is_ok());
    }

    #[test]
    fn allows_local_and_private_servers() {
        assert!(ensure_url_allowed("http://localhost:11434/api/tags").is_ok());
        assert!(ensure_url_allowed("http://127.0.0.1:1234/v1/models").is_ok());
        assert!(ensure_url_allowed("http://192.168.1.20:8080/x").is_ok());
        assert!(ensure_url_allowed("http://[::1]:11434/api").is_ok());
    }

    #[test]
    fn blocks_arbitrary_hosts_and_schemes() {
        assert!(ensure_url_allowed("https://evil.example.com/collect").is_err());
        assert!(ensure_url_allowed("https://api.openai.com.evil.example/x").is_err());
        assert!(ensure_url_allowed("file:///etc/passwd").is_err());
        assert!(ensure_url_allowed("http://8.8.8.8/").is_err());
        // Userinfo trickery must not fool host parsing.
        assert!(ensure_url_allowed("https://api.openai.com@evil.example/x").is_err());
    }
}
