type StringMatchConfig = {
  caseSensitive?: boolean;
  /** countKeywords specific */
  threshold?: number;
};

interface StringMatcher<ReturnType = boolean> {
  (str1: string, str2: string, config?: StringMatchConfig): ReturnType;
}

const defaultConfig: Required<StringMatchConfig> = {
  // Existing stored-answer matching is case-insensitive.
  caseSensitive: false,
  threshold: 1,
};

function prepStrings(
  str1: string | null | undefined,
  str2: string | null | undefined,
  config: StringMatchConfig = {},
): [string, string] {
  const merged = { ...defaultConfig, ...config };
  const normalize = (value: string | null | undefined) => {
    const text = value ?? '';
    return merged.caseSensitive ? text : text.toLowerCase();
  };
  return [normalize(str1), normalize(str2)];
}

const countMatchingStartCharacters: StringMatcher<number> = (
  str1,
  str2,
  config = {},
) => {
  const [left, right] = prepStrings(str1, str2, config);
  let matchCount = 0;
  const minLength = Math.min(left.length, right.length);
  for (let i = 0; i < minLength; i++) {
    if (left[i] === right[i]) {
      matchCount++;
    } else {
      break;
    }
  }
  return matchCount;
};

const countMatchingEndCharacters: StringMatcher<number> = (
  str1,
  str2,
  config = {},
) => {
  const [left, right] = prepStrings(str1, str2, config);
  let matchCount = 0;
  const minLength = Math.min(left.length, right.length);

  for (let i = 1; i <= minLength; i++) {
    if (left[left.length - i] === right[right.length - i]) {
      matchCount++;
    } else {
      break;
    }
  }
  return matchCount;
};

const exact: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return left === right;
};

const startsWith: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return left.startsWith(right);
};

const isPrefix: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return right.startsWith(left);
};

const endsWith: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return left.endsWith(right);
};

const isSuffix: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return right.endsWith(left);
};

const contains: StringMatcher = (str1, str2, config = {}) => {
  const [left, right] = prepStrings(str1, str2, config);
  return left.includes(right);
};

/**
 * Count how many keywords str1 contains. Split str2 into keywords by comma, pipe or space.
 * @param config.threshold: how many matches to find before returning. defaults to 1
 */
const keywordCount: StringMatcher<number> = (str1, str2, config = {}) => {
  const merged = { ...defaultConfig, ...config };
  const [left, right] = prepStrings(str1, str2, merged);
  const splitters = /[,| ]/;
  let count = 0;
  const keywords = right.split(splitters).filter(Boolean);
  for (const kw of keywords) {
    if (left.includes(kw)) {
      count++;
      if (merged.threshold && count >= merged.threshold) return count;
    }
  }
  return count;
};

export default {
  keywordCount,
  contains,
  isPrefix,
  isSuffix,
  endsWith,
  exact,
  startsWith,
  countMatchingEndCharacters,
  countMatchingStartCharacters,
};
