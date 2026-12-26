import type { PostProcessingProfile } from "../settings";

export interface CorrectionPromptParts {
  instructions: string;
  input: string;
}

function getProfileInstructions(profile: PostProcessingProfile): string {
  switch (profile) {
    case "chat":
      return "This is a chat or instant message. Keep it conversational and natural. Remove filler words but preserve the casual tone.";
    case "email":
      return "This is an email message. Apply professional polish: fix grammar, improve sentence flow, ensure it reads as well-composed written communication.";
    case "code":
      return "This is being typed into a code editor. Preserve technical terms, variable names, and code-related vocabulary exactly. Do not add punctuation that would break code syntax.";
    case "translation":
      return "Focus on producing a natural, fluent translation. Prioritise meaning and naturalness in the target language over literal wording.";
    case "plain":
    default:
      return "Apply minimal cleanup. Fix obvious transcription errors and spacing only.";
  }
}

export function buildCorrectionPromptParts(
  transcript: string,
  sourceLanguage = "auto",
  targetLanguage = "",
  memoryContext = "",
  profile: PostProcessingProfile = "plain"
): CorrectionPromptParts {
  const normalizedTargetLanguage = targetLanguage.trim();
  const shouldTranslate = normalizedTargetLanguage.length > 0;
  const sourceLanguageInstruction =
    !sourceLanguage || sourceLanguage === "auto"
      ? "Infer the source language from the transcript when it is not obvious."
      : `The source language is ${sourceLanguage}.`;
  const outputLanguageInstruction = shouldTranslate
    ? `Translate the corrected transcript into ${normalizedTargetLanguage}. The final output must be entirely in ${normalizedTargetLanguage}.`
    : "Keep the corrected transcript in the original language.";

  const instructionParts = [
    getProfileInstructions(profile),
    "You clean up speech-to-text output before it is typed into another app.",
    "Correct obvious transcription mistakes, capitalization, spacing, and word boundaries.",
    shouldTranslate
      ? "When a target language is provided, first understand the intended meaning, then produce a natural translation in that target language."
      : "Do not translate unless explicitly instructed.",
    "Preserve the user's wording and meaning as closely as possible.",
    "Do not add explanations, quotes, markdown, bullet points, or commentary.",
    "Preserve spoken command phrases exactly when they appear intentional, including words like comma, period, full stop, question mark, exclamation mark, colon, semicolon, quote, open quote, close quote, apostrophe, new line, new paragraph, tab, open bracket, close bracket, open parenthesis, close parenthesis, open brace, close brace, slash, backslash, dash, underscore, plus, equals.",
    "Do not convert those command phrases into punctuation or symbols. Leave them as words so a later text-command pass can handle them.",
    sourceLanguageInstruction,
    outputLanguageInstruction,
  ];

  if (memoryContext.trim()) {
    instructionParts.push(`User-defined terms to preserve exactly: ${memoryContext.trim()}`);
  }

  instructionParts.push("Return only the final corrected transcript text.");

  return {
    instructions: instructionParts.join(" "),
    input: transcript,
  };
}

export function buildCorrectionUserPrompt(
  transcript: string,
  sourceLanguage = "auto",
  targetLanguage = "",
  memoryContext = "",
  profile: PostProcessingProfile = "plain"
): string {
  const prompt = buildCorrectionPromptParts(transcript, sourceLanguage, targetLanguage, memoryContext, profile);
  return [prompt.instructions, "", prompt.input].join("\n");
}
