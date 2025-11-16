export default (api) => ({
  name: 'demo/ping@0.1.0',
  schedule: '*/30',
  triggers: ['manual', 'interval'],
  async run() {
    const latency = Math.floor(api.random() * 100);
    api.console.log(`PONG in ${latency}ms`);
  },
});
