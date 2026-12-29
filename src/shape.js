/* src/shape.js */
/* CrossWatch Fetcher - Describes the format of an answer without its contents */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const DEPTH = 14;
const FIELDS = 700;
const ROWS = 60;
const KINDS = 12;
const MAP_SIZE = 5;
const KIND_KEY = /(^|_)(type|kind)$|Type$|Kind$|^__typename$/;
const NAME = /^[A-Za-z_$@][\w$@:.-]{0,47}$/;
const opaque = text => /\d{3,}/.test(text) || (/\d/.test(text) && text.length > 15) || text.length > 40;

export const nameOf = key => NAME.test(key) && !opaque(key) ? key : "<id>";

function leaf(value, key) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return "yes/no";
  if (typeof value === "number") {
    if (!Number.isInteger(value)) return "number with decimals";
    return value > 1e12 && value < 3e12 ? "time in milliseconds" : value > 1e9 && value < 3e9 ? "time in seconds" : "number";
  }
  if (typeof value !== "string") return typeof value;
  if (KIND_KEY.test(key) && /^[A-Za-z][A-Za-z_.-]{1,30}$/.test(value)) return `"${value}"`;
  if (!value) return "empty text";
  if (/^\d+$/.test(value)) return "digits as text";
  if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(value)) return "date and time as text";
  if (/^\d{4}-\d\d-\d\d$/.test(value)) return "date as text";
  if (/^P(?=\d|T)[\dYMWDTHS.]+$/.test(value)) return "ISO duration";
  if (/^\d+(:\d\d){1,2}$/.test(value)) return "clock as text";
  if (/^https?:\/\//.test(value)) return "address";
  return "text";
}

const empty = () => ({leaves:new Set(), objects:0, fields:null, row:null});

export function shapeOf(value) {
  let left = FIELDS;
  const add = (node, part, key, depth) => {
    if (part === null || typeof part !== "object") {
      const name = leaf(part, key);
      if (node.leaves.size < KINDS || !name.startsWith('"')) node.leaves.add(name);
      return;
    }
    if (depth >= DEPTH) return node.leaves.add("deeper");
    if (Array.isArray(part)) {
      node.row ||= empty();
      for (const entry of part.slice(0, ROWS)) add(node.row, entry, key, depth + 1);
      return;
    }
    node.objects++;
    node.fields ||= new Map();
    const names = Object.keys(part), sameRows = names.length >= MAP_SIZE && names.every(name => part[name] && typeof part[name] === "object" && !Array.isArray(part[name]))
      && new Set(names.map(name => Object.keys(part[name]).sort().join())).size === 1;
    const seen = new Set();
    for (const name of names) {
      const label = sameRows ? "<name>" : nameOf(name);
      if (!node.fields.has(label)) {
        if (left-- <= 0) return node.leaves.add("more fields");
        node.fields.set(label, {node:empty(), count:0});
      }
      const field = node.fields.get(label);
      if (!seen.has(label)) field.count++;
      seen.add(label);
      add(field.node, part[name], name, depth + 1);
    }
  };
  const show = node => {
    const parts = node.leaves.size ? [[...node.leaves].sort().join(" | ")] : [];
    if (node.fields) parts.push(Object.fromEntries([...node.fields].map(([name, field]) => [field.count < node.objects ? `${name}?` : name, show(field.node)])));
    if (node.row) parts.push(node.row.leaves.size || node.row.fields || node.row.row ? [show(node.row)] : []);
    return parts.length === 1 ? parts[0] : {either:parts};
  };
  const root = empty();
  add(root, value, "", 0);
  return show(root);
}

export function formatOf(text) {
  if (!text) return "empty answer";
  if (text.length > 6_000_000) return "too large to describe";
  try { return shapeOf(JSON.parse(text)); } catch {}
  if (!/^\s*</.test(text)) return "text that is not JSON";
  const names = found => [...new Set([...found].map(match => match[1]))].filter(name => !opaque(name)).slice(0, 30);
  return {page:/^\s*(<!doctype html|<html)/i.test(text) ? "HTML" : "XML", scripts:names(text.matchAll(/<script[^>]*\sid=["']([\w$.:-]{1,48})["']/gi)), values:names(text.matchAll(/window\.([A-Za-z_$][\w$.]{0,47})\s*=[^=]/g))};
}
