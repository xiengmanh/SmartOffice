// Ánh xạ bản ghi NDEF → dữ liệu vị trí check-in. DỰ THẢO định dạng thẻ: xem NFC_CHECKIN_API_DRAFT.md.
//
// Thẻ chứa MỘT bản ghi NDEF dạng URI (hoặc Text) với nội dung:
//   smartoffice://checkin?v=1&type=<room|office>&loc=<mã vị trí>[&sig=<token>]
// - `loc` chỉ NHẬN DIỆN vị trí. Nội dung thẻ tĩnh có thể bị đọc, chép và phát lại, nên KHÔNG phải bằng chứng xác thực:
//   quyền check-in luôn do Backend quyết định dựa trên người dùng đã đăng nhập (và `sig` nếu thẻ có chữ ký động).
// - UID của thẻ không bao giờ được đọc hay gửi đi.
// Bộ giải mã chỉ chấp nhận ASCII và bị giới hạn kích thước; mọi bất thường ném NfcError('INVALID_TAG').
const { NfcError } = require('./errors');

const SCHEME = 'smartoffice://checkin';
const TAG_VERSION = '1';
const LOCATION_TYPES = ['room', 'office'];
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_\-.~=]{1,512}$/;
const ALLOWED_PARAMS = ['v', 'type', 'loc', 'sig'];
const MAX_RECORDS = 4;
const MAX_PAYLOAD_BYTES = 1024;
// NFC Forum URI RTD: chỉ hỗ trợ mã 0x00–0x04 (không tiền tố / http(s)). Tiền tố khác bị từ chối.
const URI_PREFIXES = ['', 'http://www.', 'https://www.', 'http://', 'https://'];

const invalid = reason => new NfcError('INVALID_TAG', `Thẻ không phải thẻ check-in Smart Office hợp lệ (${reason}).`);

function asciiFrom(bytes) {
  let out = '';
  for (const byte of bytes) {
    if (!Number.isInteger(byte) || byte < 32 || byte > 126) throw invalid('nội dung không phải ASCII in được');
    out += String.fromCharCode(byte);
  }
  return out;
}
// `type` có thể là chuỗi ('T', 'U') hoặc mảng byte tùy nền tảng.
function recordType(record) {
  if (record.tnf !== 1) return null;
  const type = typeof record.type === 'string' ? record.type : Array.isArray(record.type) ? String.fromCharCode(...record.type) : null;
  return type === 'T' || type === 'U' ? type : null;
}
function decodeRecord(record) {
  const kind = recordType(record);
  if (!kind) return null;
  const payload = record.payload;
  if (!Array.isArray(payload) || payload.length < 1 || payload.length > MAX_PAYLOAD_BYTES) throw invalid('bản ghi rỗng hoặc quá lớn');
  if (kind === 'U') {
    const prefix = URI_PREFIXES[payload[0]];
    if (prefix === undefined) throw invalid('tiền tố URI không được hỗ trợ');
    return prefix + asciiFrom(payload.slice(1));
  }
  const status = payload[0];
  if (status & 0x80) throw invalid('văn bản UTF-16 không được hỗ trợ');
  return asciiFrom(payload.slice(1 + (status & 0x3f)));
}
function parseQuery(query) {
  const values = {};
  for (const part of query.split('&')) {
    const index = part.indexOf('=');
    if (index < 1) throw invalid('tham số sai định dạng');
    let key; let value;
    try { key = decodeURIComponent(part.slice(0, index)); value = decodeURIComponent(part.slice(index + 1)); } catch { throw invalid('tham số mã hóa sai'); }
    if (!ALLOWED_PARAMS.includes(key)) throw invalid(`tham số lạ "${key.slice(0, 16)}"`);
    if (Object.prototype.hasOwnProperty.call(values, key)) throw invalid('tham số bị lặp');
    values[key] = value;
  }
  return values;
}

// records: [{ tnf, type, payload }, ...] → { version, type, code, token, format }
function parseCheckinTag(records) {
  if (!Array.isArray(records) || records.length === 0) throw invalid('thẻ không có dữ liệu NDEF');
  if (records.length > MAX_RECORDS) throw invalid('quá nhiều bản ghi');
  // Bản ghi khác URI/Text (ví dụ Android Application Record) được bỏ qua.
  const candidates = [];
  records.forEach(record => {
    const text = record && typeof record === 'object' ? decodeRecord(record) : null;
    if (text !== null && text.startsWith(SCHEME)) candidates.push({ text, format: recordType(record) === 'U' ? 'uri' : 'text' });
  });
  if (candidates.length === 0) throw invalid('không phải thẻ Smart Office');
  if (candidates.length > 1) throw invalid('nhiều bản ghi check-in');
  const { text, format } = candidates[0];
  const rest = text.slice(SCHEME.length);
  if (!rest.startsWith('?') || rest.length < 2) throw invalid('thiếu tham số');
  const params = parseQuery(rest.slice(1));
  if (params.v !== TAG_VERSION) throw invalid('phiên bản định dạng không được hỗ trợ');
  if (!LOCATION_TYPES.includes(params.type)) throw invalid('loại vị trí không hợp lệ');
  if (!CODE_PATTERN.test(params.loc || '')) throw invalid('mã vị trí không hợp lệ');
  if (params.sig !== undefined && !TOKEN_PATTERN.test(params.sig)) throw invalid('token không hợp lệ');
  return { version: Number(params.v), type: params.type, code: params.loc, token: params.sig ?? null, format };
}

// Tạo bản ghi NDEF (dùng cho dữ liệu DEMO và test).
const bytesOf = text => Array.from(text, char => char.charCodeAt(0));
const uriRecord = text => ({ tnf: 1, type: [0x55], payload: [0x00, ...bytesOf(text)] });
const textRecord = (text, lang = 'en') => ({ tnf: 1, type: [0x54], payload: [lang.length, ...bytesOf(lang), ...bytesOf(text)] });
const tagUri = ({ type, code, token }) => `${SCHEME}?v=${TAG_VERSION}&type=${type}&loc=${code}${token ? `&sig=${token}` : ''}`;

module.exports = { parseCheckinTag, uriRecord, textRecord, tagUri, SCHEME, MAX_PAYLOAD_BYTES };
