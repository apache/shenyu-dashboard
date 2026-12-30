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

async function adminData(response) {
  expect(response.ok()).toBe(true);
  const { code, data, message } = await response.json();
  expect(code, message).toBe(200);
  return data;
}

test("saving Dubbo without edits preserves the stored plugin configuration", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/#/config/namespacePlugin");
  // Let the initial list render before filtering so the two requests can't race.
  await expect(page.getByRole("gridcell").first()).toBeVisible();
  const [search] = await Promise.all([
    page.waitForResponse(/\/namespace-plugin\?.*\bname=dubbo(&|$)/),
    page.getByPlaceholder("PluginName").fill("dubbo"),
  ]);
  const { dataList } = await adminData(search);
  const dubbo = dataList.find((plugin) => plugin.name === "dubbo");
  expect(dubbo).toBeDefined();
  const { id, name, pluginId, namespaceId, enabled, sort } = dubbo;
  const url = new URL(`/namespace-plugin/${id}`, search.url()).href;
  const headers = {
    "X-Access-Token": await search.request().headerValue("X-Access-Token"),
  };

  // The generated form shows threads but has no field for this extension.
  const config = {
    ...JSON.parse(dubbo.config),
    threads: 32,
    extension: { retries: 0, enabled: false, tags: ["blue", "green"] },
  };
  const seed = await page.request.put(url, {
    headers,
    data: {
      id,
      name,
      pluginId,
      namespaceId,
      enabled,
      sort,
      config: JSON.stringify(config),
    },
  });
  await adminData(seed);

  async function readPlugin() {
    const stored = await adminData(await page.request.get(url, { headers }));
    // Admin manages dateUpdated. This configuration has no write-only fields.
    const { dateUpdated, ...plugin } = stored;
    return { ...plugin, config: JSON.parse(plugin.config) };
  }

  const before = await readPlugin();
  expect(before.config).toEqual(config);
  await page
    .getByRole("row")
    .filter({ has: page.getByText("dubbo", { exact: true }) })
    .getByRole("button", { name: "Edit" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByPlaceholder("threads", { exact: true })).toHaveValue(
    "32",
  );
  const [save] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === url && response.request().method() === "PUT",
    ),
    dialog.getByRole("button", { name: "Sure" }).click(),
  ]);
  await adminData(save);
  await expect(dialog).toBeHidden();
  expect(await readPlugin()).toEqual(before);
});
