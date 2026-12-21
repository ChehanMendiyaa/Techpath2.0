function parseUserAgent(ua = "") {
  const s = String(ua);
  if (!s) {
    return { browser: "Unknown", os: "Unknown", device: "Unknown" };
  }

  const lower = s.toLowerCase();

  // Bot detection
  if (
    /(bot|crawl|spider|slurp|mediapartners|facebookexternalhit|telegrambot|whatsapp|curl|wget|python|postman|insomnia|lighthouse|uptime)/i.test(
      s
    )
  ) {
    return { browser: "Bot", os: "Bot", device: "Bot" };
  }

  // Device detection
  let device = "Desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(s)) {
    device = "Tablet";
  } else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(s)) {
    device = "Mobile";
  }

  // Browser detection
  let browser = "Other";
  if (/edg\//i.test(s)) browser = "Edge";
  else if (/opr\//i.test(s) || /opera/i.test(s)) browser = "Opera";
  else if (/samsungbrowser/i.test(s)) browser = "Samsung Internet";
  else if (/firefox|fxios/i.test(s)) browser = "Firefox";
  else if (/chrome|crios/i.test(s)) browser = "Chrome";
  else if (/safari/i.test(s) && !lower.includes("chrome")) browser = "Safari";

  // OS detection
  let os = "Other";
  if (/windows nt 10/i.test(s)) os = "Windows 10/11";
  else if (/windows/i.test(s)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(s)) os = "iOS";
  else if (/mac os x|macintosh/i.test(s)) os = "macOS";
  else if (/android/i.test(s)) os = "Android";
  else if (/cros/i.test(s)) os = "ChromeOS";
  else if (/linux/i.test(s)) os = "Linux";

  return { browser, os, device };
}

module.exports = { parseUserAgent };
