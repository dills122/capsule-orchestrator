import 'ses';

lockdown();

function evaluateBasicExpression(): void {
  const compartment = new Compartment();
  const result = compartment.evaluate('2 + 2');
  console.log('[basic] 2 + 2 =', result);
}

function inspectCompartments(): void {
  console.log('[intrinsics] frozen:', Object.isFrozen(Object.prototype));
  const compartment = new Compartment();
  console.log(
    '[intrinsics] arrays stay arrays across compartments:',
    compartment.evaluate('[]') instanceof Array,
  );
  console.log(
    '[intrinsics] compartment Function differs:',
    compartment.evaluate('Function') !== Function,
  );
  console.log(
    '[intrinsics] Function.prototype shared:',
    compartment.evaluate('Function') instanceof Function,
  );
  console.log(
    '[intrinsics] new functions capture compartment globalThis:',
    compartment.evaluate('new Function("return globalThis")()') === compartment.globalThis,
  );

  try {
    compartment.evaluate('new Function.prototype.constructor()');
  } catch {
    console.log('[intrinsics] cannot escape compartment via Function constructor');
  }
}

function demonstrateEndowments(): void {
  const compartment = new Compartment({ console });

  compartment.evaluate('console.log("[endowments] hello from inside the compartment")');
}

evaluateBasicExpression();
inspectCompartments();
demonstrateEndowments();
