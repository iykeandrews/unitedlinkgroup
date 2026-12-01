const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export function birthdayBusinessName(name: string) {
  return name.replace(/United\s*Link\s*Group/ig, 'United Link Security Agency');
}

export function birthdayEmail(firstName: string, businessName: string) {
  businessName = birthdayBusinessName(businessName);
  const name = escapeHtml(firstName);
  const business = escapeHtml(businessName);
  return {
    subject: `Happy Birthday, ${firstName}!`,
    text: `Happy Birthday, ${firstName}!\n\nWishing you a wonderful birthday and a year filled with good health, happiness and success. Thank you for the dedication and professionalism you bring to our team. We appreciate you and hope your day is truly special.\n\nWarm wishes,\nThe ${businessName} Team`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Happy Birthday</title></head>
<body style="margin:0;padding:0;background:#eef1f6;color:#16213b;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">A birthday wish from your ${business} team.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef1f6"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="padding:28px 32px 20px;background:#101b35;color:#f7d896;text-align:center;font-size:13px;font-weight:bold;letter-spacing:2px">${business}</td></tr>
<tr><td style="background:#101b35;text-align:center"><img src="cid:birthday-celebration" width="600" height="160" alt="Gold and teal balloons, stars and confetti celebrating your birthday" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:36px 32px 40px;text-align:center">
<p style="margin:0 0 12px;color:#9b7436;font-size:12px;letter-spacing:3px;font-weight:bold">CELEBRATING YOU</p>
<h1 style="margin:0 0 8px;font-family:Georgia,serif;font-size:38px;line-height:1.2;color:#101b35">Happy Birthday!</h1>
<p style="margin:0 0 28px;font-size:22px;color:#215e68">${name}</p>
<div style="width:54px;height:3px;background:#d4ad64;margin:0 auto 28px"></div>
<p style="margin:0 0 18px;font-size:16px;line-height:1.8;color:#4b5568">Wishing you a wonderful birthday and a year filled with good health, happiness and success.</p>
<p style="margin:0 0 26px;font-size:16px;line-height:1.8;color:#4b5568">Thank you for the dedication and professionalism you bring to our team. We appreciate you and hope your day is truly special.</p>
<p style="margin:0;font-size:15px;line-height:1.8;color:#16213b">Warm wishes,<br><strong>The ${business} Team</strong></p>
</td></tr><tr><td style="padding:20px 28px;border-top:1px solid #eceff3;text-align:center;font-size:12px;line-height:1.6;color:#687386">A special birthday greeting for a valued member of our team.</td></tr>
</table></td></tr></table></body></html>`,
  };
}
