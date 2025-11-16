export default (api) => ({
  name: 'greet-user',
  triggers: ['manual', 'startup'],
  async run() {
    api.console.log(`Hello from Capsule Orchestrator ${api.version}`);
  },
});
