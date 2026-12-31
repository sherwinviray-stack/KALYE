import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/notifications/schedule-email', async (req, res) => {
  const { recipientEmail, recipientName, subject, body } = req.body ?? {};
  if (!recipientEmail || !subject || !body) {
    return res.status(400).json({ error: 'recipientEmail, subject, and body are required.' });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM || 'Kalye Luma Workspace <schedules@kalyeluma.shop>';

  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [String(recipientEmail)],
          subject: String(subject),
          text: String(body),
        }),
      });
      if (!response.ok) {
        const text = await response.text();
        return res.status(502).json({
          deliveryMode: 'queued_local',
          error: `Email provider returned ${response.status}: ${text.slice(0, 200)}`,
        });
      }
      return res.json({
        deliveryMode: 'smtp_sent',
        recipientEmail,
        recipientName,
        sentAt: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(502).json({
        deliveryMode: 'queued_local',
        error: err instanceof Error ? err.message : 'Email dispatch failed',
      });
    }
  }

  // Honest fallback when no email API key is configured on the server
  return res.json({
    deliveryMode: 'queued_local',
    recipientEmail,
    recipientName,
    sentAt: new Date().toISOString(),
    notice: 'Queued in Schedule Email Log (configure RESEND_API_KEY for live outbound email).',
  });
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Kalye Luma Workspace server listening on http://localhost:${port}`);
  });
}

start();
