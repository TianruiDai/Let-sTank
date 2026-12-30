// CI copies this probe into the installed CodeBuddy package so it can reuse the
// bundled MCP client. Exercise the SDK over the same stdio transport without
// asking a model for any response.
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const client = new Client({ name: 'tank-integration', version: '1.0' }, {
  capabilities: {}, versionNegotiation: { mode: 'auto' }
});
const transport = new StdioClientTransport({
  command: 'python', args: ['-B', '-X', 'utf8', 'tools/local_ai/mcp_maps.py'],
  cwd: process.cwd()
});
try {
  await client.connect(transport);
  const {tools} = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name), ['list_maps', 'read_map', 'draft_map', 'review_map']);
  const result = await client.callTool({ name: 'list_maps', arguments: {} });
  assert.match(result.content[0].text, /dune-pass/);
  console.log('MCP SDK negotiation + list_maps OK');
} finally {
  await client.close();
}
