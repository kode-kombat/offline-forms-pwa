// Process-lifecycle fixtures only: no real tunnel, DNS override or simulated HTTPS
// result in these fixtures is evidence of TLS. The separate HTTPS journey proves TLS.
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  cp = require('node:child_process'),
  net = require('node:net'),
  http = require('node:http');
const root = path.resolve(__dirname, '..'),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function unusedPort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}
async function waitFor(fn, label) {
  for (let i = 0; i < 200; i++) {
    if (await fn()) return;
    await sleep(100);
  }
  throw Error(label);
}
for (const mode of ['before-tunnel-url', 'dns-readiness', 'callback'])
  for (const signal of ['SIGINT', 'SIGTERM'])
    test(
      signal +
        ' cleans owned resources during ' +
        mode +
        ' and retains an unrelated service',
      async () => {
        const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'https-lifecycle-')),
          port = await unusedPort(),
          canary = http.createServer((_q, r) => r.end('unrelated'));
        await new Promise((r) => canary.listen(0, '127.0.0.1', r));
        let child;
        const fake = path.join(fixture, 'fake-cloudflared');
        fs.writeFileSync(
          fake,
          `#!${process.execPath}\nconst fs=require('node:fs');if(process.argv.includes('--version')){console.log('synthetic lifecycle fixture');process.exit(0);}fs.writeFileSync(${JSON.stringify(fixture + '/tunnel.pid')},String(process.pid));if(${JSON.stringify(mode)}!=='before-tunnel-url')console.log('https://lifecycle-fixture.trycloudflare.com');setInterval(()=>{},1000);\n`,
          { mode: 0o700 }
        );
        const launcher = path.join(fixture, 'launch.cjs');
        fs.writeFileSync(
          launcher,
          `
const fs=require('node:fs'),cp=require('node:child_process'),dns=require('node:dns/promises');
const originalSpawn=cp.spawn;cp.spawn=function(file,args,options){const child=originalSpawn(file,args,options);if(args?.[0]==='apps/node-api/src/server.mjs')fs.writeFileSync(${JSON.stringify(fixture + '/node.pid')},String(child.pid));return child;};
if(${JSON.stringify(mode)}==='callback'){
 dns.Resolver.prototype.resolve4=async()=>['127.0.0.1'];
 const actualFetch=globalThis.fetch;globalThis.fetch=(url,options)=>String(url).startsWith('https://lifecycle-fixture.trycloudflare.com')?Promise.resolve(new Response('{}',{status:200})):actualFetch(url,options);
}
const {runHTTPSLab}=require(${JSON.stringify(path.join(root, 'scripts/https-lab.cjs'))});
runHTTPSLab(${JSON.stringify(mode)}==='callback'?async({onCleanup})=>{onCleanup(()=>fs.writeFileSync(${JSON.stringify(fixture + '/callback-cleaned')},'yes'));fs.writeFileSync(${JSON.stringify(fixture + '/callback-ready')},'yes');await new Promise(()=>{});}:undefined).catch(e=>{console.error(e.message);process.exitCode=e.exitCode||1;});
`
        );
        const log = fs.openSync(path.join(fixture, 'log'), 'a');
        try {
          child = cp.spawn(process.execPath, [launcher], {
            cwd: root,
            env: {
              ...process.env,
              CLOUDFLARED_BINARY: fake,
              HTTPS_LAB_PORT: String(port),
              HTTPS_LAB_ORIGIN: ''
            },
            stdio: ['ignore', log, log]
          });
          await waitFor(
            () =>
              fs.existsSync(
                fixture +
                  (mode === 'before-tunnel-url'
                    ? '/tunnel.pid'
                    : mode === 'callback'
                      ? '/callback-ready'
                      : '/node.pid')
              ),
            'Lifecycle fixture did not reach requested phase.'
          );
          if (mode === 'dns-readiness')
            await waitFor(async () => {
              try {
                const r = await fetch('http://127.0.0.1:' + port + '/api/health', {
                  signal: AbortSignal.timeout(500)
                });
                await r.arrayBuffer();
                return r.ok;
              } catch {
                return false;
              }
            }, 'Owned API not ready.');
          child.kill(signal);
          await waitFor(
            () => child.exitCode !== null || child.signalCode !== null,
            'Controller did not finish cancellation.'
          );
          assert.equal(child.exitCode, signal === 'SIGINT' ? 130 : 143);
          for (const name of ['node.pid', 'tunnel.pid'])
            if (fs.existsSync(path.join(fixture, name)))
              assert.equal(
                alive(Number(fs.readFileSync(path.join(fixture, name), 'utf8'))),
                false,
                'Owned ' + name + ' survived parent cancellation.'
              );
          if (mode === 'callback')
            assert.equal(fs.readFileSync(fixture + '/callback-cleaned', 'utf8'), 'yes');
          const response = await fetch('http://127.0.0.1:' + canary.address().port);
          assert.equal(await response.text(), 'unrelated');
        } finally {
          if (child && child.exitCode === null && child.signalCode === null)
            child.kill('SIGKILL');
          for (const name of ['node.pid', 'tunnel.pid'])
            if (fs.existsSync(path.join(fixture, name))) {
              const pid = Number(fs.readFileSync(path.join(fixture, name), 'utf8'));
              if (alive(pid)) process.kill(pid, 'SIGKILL');
            }
          fs.closeSync(log);
          await new Promise((r) => canary.close(r));
          fs.rmSync(fixture, { recursive: true, force: true });
        }
      }
    );
