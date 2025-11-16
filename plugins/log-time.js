export default (api) => ({
  name: 'log-time',
  schedule: '*/10',
  triggers: ['manual', 'interval'],
  async run() {
    api.console.log('Current timestamp', new Date().toISOString());
  },
});
