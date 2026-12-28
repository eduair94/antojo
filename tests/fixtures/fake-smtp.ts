import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';

export interface ReceivedMail {
  to: string[];
  /** Headers and body as they came, with the lines of long headers joined. */
  raw: string;
  /** The subject as a person reads it. */
  subject: string;
}

/** "=?UTF-8?Q?baj=C3=B3?=" as text (RFC 2047): two in a row are one, without the space between. */
function decoded(header: string): string {
  return header.replace(/\?=\s+=\?/g, '?==?').replace(/=\?utf-8\?([qb])\?(.*?)\?=/gi, (_, how: string, text: string) =>
    how.toLowerCase() === 'b'
      ? Buffer.from(text, 'base64').toString()
      : Buffer.from(
          text.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (_byte, hex: string) => String.fromCharCode(parseInt(hex, 16))),
          'latin1',
        ).toString(),
  );
}

/** A mail server that keeps what it is given, for tests: nothing leaves this machine. `answers` says what it replies to a command, by its first word; 'cut' hangs up instead. */
export async function fakeSmtp(): Promise<{ port: number; mails: ReceivedMail[]; answers: Map<string, string>; close: () => Promise<void> }> {
  const mails: ReceivedMail[] = [];
  const answers = new Map<string, string>();
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket)).on('error', () => {});
    let to: string[] = [];
    let data: string | null = null;
    let pending = '';
    const say = (line: string) => (line === 'cut' ? socket.destroy() : socket.write(`${line}\r\n`));
    say('220 fake');
    socket.on('data', (chunk) => {
      pending += chunk.toString('utf8');
      for (;;) {
        if (data !== null) {
          const end = pending.indexOf('\r\n.\r\n');
          if (end < 0) return;
          const raw = pending.slice(0, end).replace(/\r\n[ \t]+/g, ' ');
          mails.push({ to, raw, subject: decoded(/^Subject: (.*)$/m.exec(raw)?.[1] ?? '') });
          pending = pending.slice(end + 5);
          data = null;
          to = [];
          say(answers.get('.') ?? '250 taken');
          continue;
        }
        const end = pending.indexOf('\r\n');
        if (end < 0) return;
        const line = pending.slice(0, end);
        pending = pending.slice(end + 2);
        const command = line.split(/[ :]/)[0].toUpperCase();
        const answer = answers.get(command);
        if (command === 'RCPT' && !answer) to.push(/<(.+)>/.exec(line)![1]);
        if (command === 'DATA' && !answer) data = '';
        say(answer ?? (command === 'DATA' ? '354 go on' : command === 'QUIT' ? '221 bye' : '250 ok'));
        if (command === 'QUIT') socket.end();
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    mails,
    answers,
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}
