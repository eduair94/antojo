import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { API_EXAMPLES, MCP_ADDRESS, MCP_CLIENTS, MCP_TOOLS, MCP_URL, REPO_SLUG, SKILL_INSTALLS } from '@/lib/developers';

const read = (path: string) => readFileSync(path, 'utf8');
const SKILL_DIR = 'plugins/antojo/skills/antojo';

describe('developer snippets', () => {
  const all = [MCP_ADDRESS, ...MCP_CLIENTS, ...SKILL_INSTALLS, ...API_EXAMPLES];

  it('have unique ids (they name the analytics event)', () => {
    expect(new Set(all.map((snippet) => snippet.id)).size).toBe(all.length);
  });

  it('point every MCP client at the one server URL', () => {
    for (const snippet of MCP_CLIENTS) expect(snippet.code, snippet.id).toContain(MCP_URL);
  });

  it('are valid JSON when they are JSON files', () => {
    for (const snippet of all.filter((item) => item.kind === 'json')) expect(() => JSON.parse(snippet.code), snippet.id).not.toThrow();
  });

  it('install from this repository', () => {
    expect(REPO_SLUG).toBe('eduair94/antojo');
    expect(SKILL_INSTALLS.find((snippet) => snippet.id === 'npx-skills')?.code).toBe('npx skills add eduair94/antojo');
  });
});

describe('plugin and skill files agree with the page', () => {
  it('the Claude Code plugin bundles the same MCP server', () => {
    const plugin = JSON.parse(read('plugins/antojo/.claude-plugin/plugin.json'));
    expect(plugin.mcpServers.antojo).toEqual({ type: 'http', url: MCP_URL });
    const marketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
    expect(marketplace.plugins.map((entry: { source: string }) => entry.source)).toEqual(['./plugins/antojo']);
  });

  it('the skill lists the same MCP tools and URL', () => {
    const api = read(`${SKILL_DIR}/references/api.md`);
    expect(api).toContain(MCP_URL);
    for (const tool of MCP_TOOLS) expect(api, tool.name).toContain(`\`${tool.name}\``);
    expect(read(`${SKILL_DIR}/SKILL.md`)).toContain(MCP_URL);
  });

  it('the skill name matches its folder', () => {
    expect(read(`${SKILL_DIR}/SKILL.md`)).toMatch(/^---\nname: antojo\n/);
  });
});
