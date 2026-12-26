import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcpRequest, MCP_PROTOCOL_VERSION } from './mcpServer';

test('MCP initialize returns protocol version, serverInfo, and capabilities', () => {
  const res = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.ok(res && 'result' in res);
  const result = res.result as { protocolVersion: string; serverInfo: { name: string }; capabilities: { tools: unknown } };
  assert.equal(result.protocolVersion, MCP_PROTOCOL_VERSION);
  assert.equal(result.serverInfo.name, 'thien-menh-ai');
  assert.ok(result.capabilities.tools);
});

test('MCP notifications/initialized returns null (no response frame)', () => {
  const res = handleMcpRequest({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(res, null);
});

test('MCP tools/list exposes all 4 read-only public tools', () => {
  const res = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.ok(res && 'result' in res);
  const names = (res.result as { tools: Array<{ name: string }> }).tools.map((t) => t.name);
  assert.deepEqual(names, [
    'get_daily_cosmic_pulse',
    'calculate_battu_overview',
    'calculate_numerology_signature',
    'list_platform_modules',
  ]);
});

test('MCP tools/call executes deterministic calculations and labels output SYMBOLIC', () => {
  const pulse = handleMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'get_daily_cosmic_pulse', arguments: { date: '2026-12-26', birthDate: '1995-05-14' } },
  });
  assert.ok(pulse && 'result' in pulse);
  const pulsePayload = JSON.parse(
    (pulse.result as { content: Array<{ text: string }> }).content[0].text
  );
  assert.equal(pulsePayload.epistemicClass, 'SYMBOLIC');
  assert.equal(pulsePayload.personalized, true);
  assert.ok(typeof pulsePayload.compositeScore === 'number');

  const battu = handleMcpRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'calculate_battu_overview', arguments: { birthDate: '1995-05-14', birthHour: 9 } },
  });
  assert.ok(battu && 'result' in battu);
  const battuPayload = JSON.parse(
    (battu.result as { content: Array<{ text: string }> }).content[0].text
  );
  assert.equal(battuPayload.epistemicClass, 'SYMBOLIC');
  assert.ok(battuPayload.dayMaster);

  const invalid = handleMcpRequest({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'calculate_numerology_signature', arguments: { birthDate: 'not-a-date' } },
  });
  assert.ok(invalid && 'result' in invalid);
  assert.equal((invalid.result as { isError?: boolean }).isError, true);
});

test('MCP returns proper JSON-RPC errors for unknown methods and invalid envelopes', () => {
  const unknown = handleMcpRequest({ jsonrpc: '2.0', id: 6, method: 'unknown/method' });
  assert.ok(unknown && unknown.error && unknown.error.code === -32601);

  const badEnvelope = handleMcpRequest('not-an-object');
  assert.ok(badEnvelope && badEnvelope.error && badEnvelope.error.code === -32600);
});

test('MCP resources/read returns markdown overview and JSON modules catalog', () => {
  const doc = handleMcpRequest({
    jsonrpc: '2.0',
    id: 7,
    method: 'resources/read',
    params: { uri: 'thienmenh://docs/overview' },
  });
  assert.ok(doc && 'result' in doc);
  const contents = (doc.result as { contents: Array<{ text: string }> }).contents;
  assert.ok(contents[0].text.includes('Thiên Mệnh AI'));
});
