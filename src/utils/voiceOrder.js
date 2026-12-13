const digitWords = [
 'zero oh nil பூஜ்ஜியம் பூச்சியம் சுழியம் ஜீரோ ஸீரோ',
 'one ஒன்று ஒரு ஒன்னு ஒன்',
 'two இரண்டு இரு ரெண்டு டூ',
 'three மூன்று மூணு த்ரீ',
 'four நான்கு நாலு ஃபோர் போர்',
 'five ஐந்து அஞ்சு ஃபைவ் பைவ்',
 'six ஆறு சிக்ஸ்',
 'seven ஏழு செவன்',
 'eight எட்டு எயிட்',
 'nine ஒன்பது ஒம்பது நைன்',
];
const digits = new Map(digitWords.flatMap((words, value) => words.split(' ').map(word => [word, value])));
const englishTeens = 'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tamilTeens = 'பத்து பதினொன்று பன்னிரண்டு பதின்மூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது'.split(' ');
const tens = [
 ['twenty','இருபது','இருபத்து','இருபத்தி'], ['thirty','முப்பது','முப்பத்து','முப்பத்தி'],
 ['forty','நாற்பது','நாற்பத்து','நாற்பத்தி'], ['fifty','ஐம்பது','ஐம்பத்து','ஐம்பத்தி'],
 ['sixty','அறுபது','அறுபத்து','அறுபத்தி'], ['seventy','எழுபது','எழுபத்து','எழுபத்தி'],
 ['eighty','எண்பது','எண்பத்து','எண்பத்தி'], ['ninety','தொண்ணூறு','தொண்ணூற்று','தொண்ணூத்தி'],
];
function normalize(text) {
 return text.normalize('NFKC').toLowerCase().replace(/[௦-௯]/g, digit => String(digit.codePointAt(0)-0xbe6));
}
function trimSpeech(text) {
 return text.trim().replace(/^[,:;\s]+|[.,!?;:\s]+$/g, '').replace(/^(?:is|number|எண்|நம்பர்)\s+/u, '');
}
function parseCode(text) {
 const words = trimSpeech(text).split(/\s+/);
 if (!words.every(word => /^\d+$/.test(word) || digits.has(word))) return null;
 const code = words.map(word => digits.has(word) ? String(digits.get(word)) : word).join('');
 return /^\d{1,12}$/.test(code) && /[1-9]/.test(code) ? code.padStart(3,'0') : null;
}
function parseQuantity(text) {
 const value = trimSpeech(text).replace(/\s+(?:pieces?|units?|pcs|beds?|மெத்தைகள்?|பீஸ்|பீஸ்கள்|எண்ணிக்கை)$/u, '');
 if (/^[1-9]\d{0,4}$/.test(value)) return Number(value);
 if (digits.has(value)) return digits.get(value);
 for (const words of [englishTeens,tamilTeens]) {
  if (words.includes(value)) return 10 + words.indexOf(value);
 }
 for (const [index, words] of tens.entries()) {
  for (const word of words) {
   const base = (index+2)*10;
   if (value === word) return base;
   if (value.startsWith(word)) {
    const remainder = value.slice(word.length).replace(/^[\s-]+/, '');
    if (digits.has(remainder) && digits.get(remainder) > 0) return base + digits.get(remainder);
   }
  }
 }
 return null;
}

export function parseVoiceOrder(transcript) {
 if (typeof transcript !== 'string') return null;
 const text = normalize(transcript);
 const codeLabels = [...text.matchAll(/\b(?:code|sku)\b|(?:குறியீடு|கோடு|கோட்)/gu)];
 const quantityLabels = [...text.matchAll(/\b(?:qty|quantity)\b|(?:அளவு|எண்ணிக்கை|குவாண்டிட்டி|குவான்டிட்டி)/gu)];
 if (codeLabels.length !== 1 || quantityLabels.length !== 1 || codeLabels[0].index >= quantityLabels[0].index) return null;
 const [codeLabel] = codeLabels;
 const [quantityLabel] = quantityLabels;
 const codeText = text.slice(codeLabel.index + codeLabel[0].length, quantityLabel.index)
   .replace(/(?:\bproduct|பொருள்)[,\s]*$/u, '');
 const code = parseCode(codeText);
 const quantity = parseQuantity(text.slice(quantityLabel.index + quantityLabel[0].length));
 return code && quantity > 0 ? {code, quantity} : null;
}

export function matchVoiceOrder(transcript, options) {
 const order = parseVoiceOrder(transcript);
 if (!order) return {error:'Say the product code and quantity again, or enter them manually.'};
 const matches = options.filter(option => option.value && option.productCode === order.code);
 if (matches.length !== 1) return {error:`Product code ${order.code} is unavailable in this outlet’s catalogue.`};
 return {...order, product:matches[0]};
}
