/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

function targets(value) {
  return [
    ...new Set(
      (Array.isArray(value) ? value : String(value ?? "").split(","))
        .map((name) => name?.trim())
        .filter(Boolean),
    ),
  ];
}

export function orderFields(values, anchored) {
  return {
    sort: anchored ? 0 : values.sort,
    sortAfter: anchored ? targets(values.sortAfter) : [],
    sortBefore: anchored ? targets(values.sortBefore) : [],
  };
}

// A partial graph can miss constraints. Leave validation to admin in that case.
export async function loadScope(fetchPage, params = {}) {
  const rows = [];
  let total;
  try {
    for (let currentPage = 1; ; currentPage += 1) {
      // eslint-disable-next-line no-await-in-loop
      const result = await fetchPage({ ...params, currentPage, pageSize: 100 });
      if (result?.code !== 200) return null;
      const { page, dataList } = result.data;
      total = total ?? page.totalCount;
      if (
        !Number.isInteger(total) ||
        total !== page.totalCount ||
        !Array.isArray(dataList)
      )
        return null;
      rows.push(...dataList);
      if (rows.length === total)
        return new Set(rows.map((row) => row.name)).size === total
          ? rows
          : null;
      if (!dataList.length || rows.length > total) return null;
    }
  } catch {
    return null;
  }
}

function conflict(rows) {
  const edges = new Map(rows.map((row) => [row.name, []]));
  const fixed = new Map();
  rows.forEach(({ name, sort, sortAfter, sortBefore }) => {
    if (sort > 0) fixed.set(name, sort);
    targets(sortAfter).forEach((target) => edges.get(target)?.push(name));
    targets(sortBefore).forEach((target) => {
      if (edges.has(target)) edges.get(name).push(target);
    });
  });

  // Reverse postorder gives a topological order unless a path loops back.
  const done = new Set();
  const stack = [];
  const ordered = [];
  function visit(name) {
    if (done.has(name)) return null;
    const start = stack.indexOf(name);
    if (start >= 0) return stack.slice(start);
    stack.push(name);
    for (const next of edges.get(name)) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    done.add(name);
    ordered.push(name);
    return null;
  }
  for (const { name } of rows) {
    const cycle = visit(name);
    if (cycle) return cycle;
  }

  // Propagate the largest fixed predecessor. A raw zero sorts ahead of
  // a manual plugin in an effective-order tie, so the lower bound is strict.
  const paths = new Map();
  for (const name of ordered.reverse()) {
    const path = paths.get(name);
    if (fixed.has(name) && path && fixed.get(path[0]) >= fixed.get(name))
      return path;
    const lower = fixed.has(name) ? [name] : path;
    if (lower) {
      edges.get(name).forEach((next) => {
        const prior = paths.get(next);
        if (!prior || fixed.get(lower[0]) > fixed.get(prior[0]))
          paths.set(next, [...lower, next]);
      });
    }
  }
  return null;
}

export function orderError(plugin, anchored, rows) {
  const { name, sort } = plugin;
  const { sortAfter, sortBefore } = orderFields(plugin, true);
  const all = [...sortAfter, ...sortBefore];
  if (
    anchored
      ? sort !== 0 || !all.length
      : !Number.isInteger(sort) || sort < 1 || all.length
  ) {
    return { key: "SHENYU.ORDER.INVALID" };
  }
  if (all.includes(name)) return { key: "SHENYU.ORDER.SELF" };
  if (rows && name) {
    const names = conflict([
      ...rows.filter((row) => row.name !== name),
      plugin,
    ]);
    if (names) return { key: "SHENYU.ORDER.CONFLICT", names };
  }
  return undefined;
}
