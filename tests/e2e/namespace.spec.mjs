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

import { expect } from "@playwright/test";
import { test } from "./admin.mjs";
import { signIn } from "./sign-in.mjs";

async function addMetadata(page, namespace) {
  const path = `/orders/${namespace.name}`;
  await page.getByRole("button", { name: /Add$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("AppName").fill("orders");
  await dialog.getByPlaceholder("MethodName").fill("list");
  await dialog.getByPlaceholder("Path", { exact: true }).fill(path);
  await dialog.getByPlaceholder("Interface").fill("example.OrderService");
  await dialog.getByRole("combobox").click();
  await page.getByRole("option", { name: /http$/ }).click();
  const [response] = await Promise.all([
    page.waitForResponse("**/meta-data/createOrUpdate"),
    dialog.getByRole("button", { name: "Sure" }).click(),
  ]);
  expect(response.request().postDataJSON()).toMatchObject({
    namespaceId: namespace.namespaceId,
    path,
  });
  expect(await response.json()).toMatchObject({ code: 200 });
  const row = page.getByRole("row").filter({ hasText: path });
  await expect(row).toBeVisible();
  return row;
}

async function switchNamespace(page, namespace) {
  const select = page.getByRole("combobox", { name: "Namespace" });
  await select.click();
  const [response] = await Promise.all([
    page.waitForResponse("**/meta-data/queryList?*"),
    page.getByRole("option", { name: namespace.name }).click(),
  ]);
  expect(new URL(response.url()).searchParams.get("namespaceId")).toBe(
    namespace.namespaceId,
  );
  expect(await response.json()).toMatchObject({ code: 200 });
  await expect(select).toContainText(namespace.name);
}

test("metadata reads and writes follow the selected namespace", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/#/config/namespace");
  await page.getByRole("button", { name: /Add$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("namespaceName").fill("west");
  const [list] = await Promise.all([
    // The header's initial namespace request can still be in flight.
    page.waitForResponse(async (response) => {
      if (!response.url().endsWith("/namespace/list")) return false;
      const { data } = await response.json();
      return data.some(({ name }) => name === "west");
    }),
    dialog.getByRole("button", { name: "Sure" }).click(),
  ]);
  const { code, data } = await list.json();
  expect(code).toBe(200);
  const original = data.find(({ name }) => name === "default");
  const west = data.find(({ name }) => name === "west");
  expect(original).toBeDefined();

  await page.goto("/#/config/metadata");
  const defaultRow = await addMetadata(page, original);

  await switchNamespace(page, west);
  await expect(defaultRow).toHaveCount(0);
  const westRow = await addMetadata(page, west);

  await switchNamespace(page, original);
  await expect(defaultRow).toBeVisible();
  await expect(westRow).toHaveCount(0);

  await switchNamespace(page, west);
  await expect(westRow).toBeVisible();
  await expect(defaultRow).toHaveCount(0);
});
