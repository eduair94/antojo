import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { API_EXAMPLES, MCP_ADDRESS, MCP_CLIENTS, MCP_REGISTRY_NAME, MCP_TOOLS, MCP_URL, REPO_SLUG, SKILL_INSTALLS } from '@/lib/developers';
import { SITE_HOSTS } from '@/lib/site-address';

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

  it('the MCP Registry entry names the same server, under the namespace this site proves', () => {
    const server = JSON.parse(read('server.json'));
    expect(server.name).toBe(MCP_REGISTRY_NAME);
    expect(server.remotes).toEqual([{ type: 'streamable-http', url: MCP_URL }]);
    expect(server.description.length).toBeLessThanOrEqual(100);
    // HTTP auth: https://antojo.cambio-uruguay.com/.well-known/mcp-registry-auth proves com.cambio-uruguay.antojo/*.
    // That host keeps answering the file after a change of address (lib/site-address.ts), so the published name stays.
    const provedAt = server.name.split('/')[0].split('.').reverse().join('.');
    expect(SITE_HOSTS).toContain(provedAt);
    expect(read('public/.well-known/mcp-registry-auth')).toMatch(/^v=MCPv1; k=ed25519; p=[A-Za-z0-9+/]{43}=\n?$/);
  });

  it('the skill name matches its folder', () => {
    expect(read(`${SKILL_DIR}/SKILL.md`)).toMatch(/^---\nname: antojo\n/);
  });
});
