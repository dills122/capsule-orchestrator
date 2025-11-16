export default (api) => ({
  name: 'demo/greet-user@0.1.0',
  triggers: ['manual', 'startup'],
  async run() {
    api.console.log(`Hello from Capsule Orchestrator ${api.version}`);
  },
});
