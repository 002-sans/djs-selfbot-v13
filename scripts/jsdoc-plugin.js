'use strict';

/* JSDoc plugin used by generate-docs.js. The sources are never modified on disk. */
const { posix } = require('node:path');
const util = require('node:util');

// JSDoc 3 relies on helpers that were removed from Node.js 23+
util.isArray ??= Array.isArray;
util.isDate ??= util.types.isDate;
util.isError ??= value => value instanceof Error;
util.isRegExp ??= util.types.isRegExp;

const IMPORT = /import\('([^']+)'\)(?:\.(\w+))?/g;
const ARROW = /\((?:[^()]|\([^()]*\))*\) => (?:\w+(?:<[^<>]*>)?)/g;
const INTERSECTION = /(\w+) & \{[^{}]*\}/g;
// Object types using string literals are not supported, the others are
const OBJECT = /\{[^{}]*'[^{}]*\}/g;

/**
 * Converts a TypeScript type expression to one supported by JSDoc.
 * @param {string} type Type expression, without the surrounding braces
 * @returns {string}
 * @private
 */
function convertType(type) {
  return type
    .replace(IMPORT, (_, path, name) => name ?? posix.basename(path, '.js').replace(/^node:/, ''))
    .replace(ARROW, 'Function')
    .replace(INTERSECTION, '$1')
    .replace(OBJECT, 'Object');
}

/**
 * Converts the type of every tag of a comment.
 * @param {string} comment JSDoc comment
 * @returns {string}
 * @private
 */
function convertComment(comment) {
  let output = '';
  let last = 0;
  for (const match of comment.matchAll(/@(?:type|param|returns?|property|prop|typedef)[ \t]+\{/g)) {
    const start = match.index + match[0].length;
    let depth = 1;
    let end = start;
    for (; end < comment.length && depth; end++) {
      if (comment[end] === '{') depth++;
      else if (comment[end] === '}') depth--;
    }
    // Unbalanced braces: left as is, so that JSDoc reports the error
    if (depth) continue;
    const type = comment.slice(start, end - 1);
    // A type written on several lines is left as is, to keep the line numbers
    if (type.includes('\n')) continue;
    output += comment.slice(last, start) + convertType(type);
    last = end - 1;
  }
  return output + comment.slice(last);
}

exports.handlers = {
  beforeParse(event) {
    event.source = event.source.replace(/\r\n/g, '\n').replace(/\/\*\*[\s\S]*?\*\//g, convertComment);
  },
  // Docgen requires a type on the members: getters documented with `@returns` use it
  newDoclet({ doclet }) {
    if (doclet.kind === 'member' && !doclet.type) doclet.type = doclet.returns?.[0]?.type;
  },
};
