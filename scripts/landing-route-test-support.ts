/**
 * Reading the callout fade of the landing-route film from the live code of W.call in
 * video/landing-route/film/kit/pagewin.js. The tests live in scripts/landing-route-film.test.ts;
 * the coverage config skips *-test-support.ts.
 */
import assert from 'node:assert/strict';

import ts from 'typescript';

const spaced = (text: string): string => text.replace(/\s+/gu, '');
const walkNodes = (node: ts.Node, visit: (node: ts.Node) => void): void => {
  visit(node);
  ts.forEachChild(node, (child) => walkNodes(child, visit));
};

// Вызов стоит отдельным оператором в then-ветке if (o2.until != null): сам then или оператор его
// блока, а сам if — оператор верхнего уровня тела W.call. Так `false && tl.to(…)`, вложенный
// `if (false)`, else-ветка и обёртка `if (false) { … }` или функцией не засчитываются.
const guarded = (call: ts.CallExpression, body: ts.Node): boolean => {
  const stmt = call.parent;
  if (!ts.isExpressionStatement(stmt)) return false;
  const then = ts.isBlock(stmt.parent) ? stmt.parent : stmt;
  const guard = then.parent;
  return (
    ts.isIfStatement(guard) &&
    guard.parent === body &&
    guard.thenStatement === then &&
    spaced(guard.expression.getText()) === 'o2.until!=null'
  );
};

// Действующее исчезновение: tl.to(e, { … }, o2.until) отдельным оператором then-ветки
// if (o2.until != null). Возвращаем объектный литерал параметров, иначе undefined.
const fadeLitOf = (
  call: ts.CallExpression,
  body: ts.Node,
): ts.ObjectLiteralExpression | undefined => {
  const args = call.arguments;
  const vars = args[1];
  if (
    args.length !== 3 ||
    args[0] === undefined ||
    args[0].getText() !== 'e' ||
    args[2] === undefined ||
    args[2].getText() !== 'o2.until' ||
    vars === undefined ||
    !ts.isObjectLiteralExpression(vars)
  )
    return undefined;
  return guarded(call, body) ? vars : undefined;
};

// Тело функции из единственного в файле присваивания W.call = … .
const wCallBody = (root: ts.Node): ts.Node => {
  const assigns: ts.BinaryExpression[] = [];
  walkNodes(root, (node) => {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.getText() === 'W.call'
    )
      assigns.push(node);
  });
  assert.equal(assigns.length, 1, 'pagewin.js: ожидалось ровно одно присваивание W.call');
  const right = assigns[0]?.right;
  const body =
    right !== undefined && (ts.isArrowFunction(right) || ts.isFunctionExpression(right))
      ? right.body
      : undefined;
  assert.ok(body !== undefined, 'pagewin.js: W.call присваивается не функция');
  return body;
};

const NO_FADE = 'pagewin.js: в W.call не найдено исчезновение выноски по until';
// Свойства, которые не сдвигают и не растягивают исчезновение; delay, repeat и прочие — нет.
const FADE_KEYS = new Set(['autoAlpha', 'duration', 'ease']);

// Числовой литерал duration в параметрах исчезновения; лазеек не оставляем.
const durationLiteralOf = (vars: ts.ObjectLiteralExpression): ts.NumericLiteral => {
  assert.ok(
    !vars.properties.some((p) => ts.isSpreadAssignment(p)),
    'pagewin.js: в параметрах исчезновения W.call есть spread',
  );
  assert.ok(
    vars.properties.every(
      (p) =>
        (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
        ts.isIdentifier(p.name),
    ),
    'pagewin.js: в параметрах исчезновения W.call не только свойства вида имя: значение',
  );
  const extra = vars.properties
    .map((p) => (p.name !== undefined && ts.isIdentifier(p.name) ? p.name.text : '?'))
    .filter((name) => !FADE_KEYS.has(name));
  assert.equal(
    extra.length,
    0,
    `pagewin.js: в параметрах исчезновения W.call лишние свойства: ${extra.join(', ')}`,
  );
  const durations = vars.properties.filter(
    (p): p is ts.PropertyAssignment | ts.ShorthandPropertyAssignment =>
      (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
      ts.isIdentifier(p.name) &&
      p.name.text === 'duration',
  );
  assert.equal(
    durations.length,
    1,
    'pagewin.js: в параметрах исчезновения W.call не одно свойство duration',
  );
  const prop = durations[0];
  assert.ok(
    prop !== undefined,
    'pagewin.js: в параметрах исчезновения W.call не одно свойство duration',
  );
  const literal =
    ts.isPropertyAssignment(prop) && ts.isNumericLiteral(prop.initializer)
      ? prop.initializer
      : undefined;
  assert.ok(
    literal !== undefined,
    'pagewin.js: duration исчезновения в W.call — не числовой литерал',
  );
  return literal;
};

// tl, в том числе в скобках: (tl), ((tl)).
const isTl = (node: ts.Expression): boolean =>
  ts.isParenthesizedExpression(node)
    ? isTl(node.expression)
    : ts.isIdentifier(node) && node.text === 'tl';

// Обращение к члену to: x.to, x?.to, x['to'], с пробелами и переносами.
const isToMember = (
  node: ts.Node,
): node is ts.PropertyAccessExpression | ts.ElementAccessExpression =>
  (ts.isPropertyAccessExpression(node) && node.name.text === 'to') ||
  (ts.isElementAccessExpression(node) &&
    ts.isStringLiteralLike(node.argumentExpression) &&
    node.argumentExpression.text === 'to');

const unparen = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) ? unparen(node.expression) : node;

// Обращение к tl.to в любом написании: tl.to, (tl).to, tl?.to, tl['to'], с пробелами и переносами.
const isTlTo = (node: ts.Node): boolean => {
  if (ts.isPropertyAccessExpression(node)) return isTl(node.expression) && node.name.text === 'to';
  if (ts.isElementAccessExpression(node))
    return (
      isTl(node.expression) &&
      ts.isStringLiteralLike(node.argumentExpression) &&
      node.argumentExpression.text === 'to'
    );
  return false;
};

// Длительность исчезновения из действующего кода W.call: единственное обращение к tl.to в теле,
// отдельный оператор then-ветки if (o2.until != null), в параметрах только autoAlpha, duration,
// ease и числовой литерал duration.
export const fadeDurationOf = (source: string): number => {
  const src = ts.createSourceFile(
    'pagewin.js',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const body = wCallBody(src);
  // Считаем каждое обращение к tl.to и каждый вызов .to с любым получателем: цепочка
  // tl.fromTo(…).to(…), псевдоним t.to(…) и tl.to.call(…) — тоже второе исчезновение.
  const found = new Set<ts.Node>();
  walkNodes(body, (node) => {
    if (isTlTo(node)) found.add(node);
    if (ts.isCallExpression(node)) {
      const callee = unparen(node.expression);
      if (isToMember(callee)) found.add(callee);
    }
  });
  const refs = [...found];
  assert.ok(refs.length > 0, NO_FADE);
  assert.equal(refs.length, 1, 'pagewin.js: в W.call больше одного вызова .to');
  const ref = refs[0];
  const call = ref?.parent;
  assert.ok(
    ref !== undefined &&
      isTlTo(ref) &&
      call !== undefined &&
      ts.isCallExpression(call) &&
      call.expression === ref,
    NO_FADE,
  );
  const vars = fadeLitOf(call, body);
  assert.ok(vars !== undefined, NO_FADE);
  return Number(durationLiteralOf(vars).text);
};
