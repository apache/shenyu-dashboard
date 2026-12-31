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

import { orderFields, orderError, loadScope } from "./pluginOrder";

const x = { name: "x", sort: 0, sortAfter: ["a"] };
const fixed = { name: "a", sort: 5, enabled: false };

it("trims targets without changing case", () => {
  expect(
    orderFields({ sortAfter: " a, , a,A, global ", sortBefore: "b" }, true),
  ).toEqual({ sort: 0, sortAfter: ["a", "A", "global"], sortBefore: ["b"] });
  expect(orderFields({ sortBefore: [null, " b "] }, true).sortBefore).toEqual([
    "b",
  ]);
  expect(orderFields(x, false).sortAfter).toEqual([]);
});

it.each([0, -1, 1.5, undefined])("rejects manual sort %s", (sort) => {
  expect(orderError({ name: "x", sort }, false)).toBeTruthy();
});

it("checks blank, self, mixed and deferred orders", () => {
  expect(orderError({ ...x, sortAfter: [" "] }, true)).toBeTruthy();
  expect(orderError({ ...x, sortBefore: ["x"] }, true)).toBeTruthy();
  expect(orderError({ ...x, sort: 2 }, true)).toBeTruthy();
  expect(orderError(x, true, [])).toBeUndefined();
});

it.each([
  [x, { name: "a", sortAfter: ["x"] }],
  [
    { name: "x", sortBefore: ["a"], sort: 0 },
    { name: "a", sortBefore: ["x"] },
  ],
  [{ ...x, sortBefore: ["a"] }, fixed],
])("rejects contradictory edges", (plugin, a) => {
  expect(orderError(plugin, true, [a]).names).toEqual(
    expect.arrayContaining(["a", "x"]),
  );
});

it("checks fixed bounds across disabled rows and replaces the edited row", () => {
  const edit = { ...x, sortBefore: ["b"] };
  expect(orderError(edit, true, [fixed, { name: "b", sort: 3 }]).names).toEqual(
    ["a", "x", "b"],
  );
  expect(
    orderError(edit, true, [
      fixed,
      { name: "b", sort: 6 },
      { name: "x", sort: 1 },
    ]),
  ).toBeUndefined();
});

it("loads every page or falls back without partial results", async () => {
  const page = (row) => ({
    code: 200,
    data: { page: { totalCount: 2 }, dataList: [row] },
  });
  const fetchPage = jest
    .fn()
    .mockResolvedValueOnce(page(fixed))
    .mockResolvedValueOnce(page(x));
  expect(await loadScope(fetchPage, { namespaceId: "n" })).toEqual([fixed, x]);
  expect(fetchPage).toHaveBeenLastCalledWith({
    namespaceId: "n",
    currentPage: 2,
    pageSize: 100,
  });
  fetchPage.mockResolvedValueOnce(page(x)).mockRejectedValueOnce(new Error());
  expect(await loadScope(fetchPage)).toBeNull();
});
