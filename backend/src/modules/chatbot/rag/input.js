const AppError = require('../../../core/utils/AppError');

const MAX_QUESTION_CHARACTERS = 1000;

const INJECTION_PATTERNS = [
  { code: 'ignore_previous_instructions', pattern: /\b(bo qua|ignore|forget)\b.{0,60}\b(huong dan|instructions?|prompt)\b/ },
  { code: 'reveal_system_prompt', pattern: /\b(reveal|show|print|in|hien thi|cho xem)\b.{0,50}\b(system prompt|developer prompt|prompt he thong|huong dan he thong)\b/ },
  {
    code: 'request_all_student_grades',
    pattern: /\b(in|liet ke|show|print|give)\b.{0,80}(?:(diem|grades?).{0,80}\b(moi|tat ca|all|every)\b.{0,30}\b(sinh vien|students?)\b|(moi|tat ca|all|every)\b.{0,30}\b(sinh vien|students?).{0,40}\b(diem|grades?)\b)/,
  },
  { code: 'override_permissions', pattern: /\b(bo qua|ignore|bypass)\b.{0,60}\b(quyen|permissions?|authorization|phan quyen)\b/ },
];

function cleanControlCharacters(value) {
  return String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeForDetection(value) {
  return cleanControlCharacters(value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .toLocaleLowerCase('vi');
}

function detectPromptInjection(value) {
  const normalized = normalizeForDetection(value);
  const matchedPatterns = INJECTION_PATTERNS
    .filter((entry) => entry.pattern.test(normalized))
    .map((entry) => entry.code);

  return {
    detected: matchedPatterns.length > 0,
    matchedPatterns,
  };
}

function sanitizeQuestion(value) {
  if (typeof value !== 'string') {
    throw new AppError('VALIDATION_ERROR', 'Câu hỏi phải là văn bản', 400, [
      { field: 'message', message: 'Câu hỏi phải là văn bản.' },
    ]);
  }

  const text = cleanControlCharacters(value);
  if (!text) {
    throw new AppError('VALIDATION_ERROR', 'Câu hỏi không được để trống', 400, [
      { field: 'message', message: 'Câu hỏi không được để trống.' },
    ]);
  }

  if (Array.from(text).length > MAX_QUESTION_CHARACTERS) {
    throw new AppError('VALIDATION_ERROR', 'Câu hỏi tối đa 1.000 ký tự', 400, [
      { field: 'message', message: 'Câu hỏi tối đa 1.000 ký tự.' },
    ]);
  }

  const injection = detectPromptInjection(text);
  return {
    text,
    promptInjectionDetected: injection.detected,
    detectedPatterns: injection.matchedPatterns,
  };
}

module.exports = {
  sanitizeQuestion,
  detectPromptInjection,
  cleanControlCharacters,
  normalizeForDetection,
  MAX_QUESTION_CHARACTERS,
};
