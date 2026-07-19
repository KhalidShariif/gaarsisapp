const DEFAULT_API_URL = 'https://api.waafipay.net/asm';
const DEFAULT_TIMEOUT_MS = 30000;

function getWaafiApiUrl() {
  return String(process.env.HURMOOD_API_URL || '').trim() || DEFAULT_API_URL;
}

function getWaafiTimeoutMs() {
  const configured = Number.parseInt(process.env.HURMOOD_TIMEOUT_MS, 10);
  return Number.isInteger(configured) && configured > 0 && configured <= 300000
    ? configured
    : DEFAULT_TIMEOUT_MS;
}

module.exports = {
  DEFAULT_API_URL,
  DEFAULT_TIMEOUT_MS,
  getWaafiApiUrl,
  getWaafiTimeoutMs,
};
