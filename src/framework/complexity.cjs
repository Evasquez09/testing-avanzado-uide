const { parse } = require('espree');

const decisions = new Set([
  'IfStatement', 'ConditionalExpression', 'WhileStatement', 'DoWhileStatement',
  'ForStatement', 'ForInStatement', 'ForOfStatement', 'CatchClause', 'LogicalExpression'
]);

function complexity(fn) {
  const source = fn.toString();
  let ast;
  try {
    ast = parse('(' + source + ')', { ecmaVersion: 'latest' });
  } catch {
    ast = parse('({' + source + '})', { ecmaVersion: 'latest' });
  }

  let score = 1;
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (decisions.has(node.type) || (node.type === 'SwitchCase' && node.test)) score++;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else visit(value);
    }
  }
  visit(ast);
  return score;
}

module.exports = { complexity };
