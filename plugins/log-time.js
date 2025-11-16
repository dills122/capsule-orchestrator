export default (api) => ({
  name: 'demo/log-time@0.1.0',
  schedule: '*/10',
  triggers: ['manual', 'interval'],
  async run() {
    api.console.log('Current timestamp', new Date().toISOString());
  },
});
