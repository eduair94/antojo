import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { askClaude } from '../../scripts/taxonomy/claude';

/** Asks ten different questions one after the other (tests/paid-answers-crash.test.ts kills it halfway). */
async function main() {
  const answers: (number | undefined)[] = [];
  for (let n = 0; n < 10; n++) {
    const { answer } = await askClaude({
      max_tokens: 100,
      system: 'test',
      output_config: { effort: 'low', format: zodOutputFormat(z.object({ n: z.number() })) },
      messages: [{ role: 'user', content: `question ${n}` }],
    });
    answers.push(answer?.n);
  }
  console.log(`answers ${answers.join(',')}`);
}

void main();
