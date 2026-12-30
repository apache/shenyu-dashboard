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

test("saved rateLimiter settings survive reopening and reloading", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/#/config/namespacePlugin");

  const edit = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: "rateLimiter" }) })
    .getByRole("button", { name: "Edit" });
  const dialog = page.getByRole("dialog", { name: "Plugin" });
  const url = dialog.getByRole("textbox", { name: "url" });
  const newUrl = "127.0.0.1:6380";

  await edit.click();
  await expect(url).toHaveValue("192.168.1.1:6379");
  await url.fill(newUrl);
  const [save] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().includes("/namespace-plugin/"),
    ),
    dialog.getByRole("button", { name: "Sure" }).click(),
  ]);
  expect(save.ok()).toBe(true);
  expect((await save.json()).code).toBe(200);
  await expect(dialog).toBeHidden();

  await edit.click();
  await expect(url).toHaveValue(newUrl);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.reload();
  await edit.click();
  await expect(url).toHaveValue(newUrl);
  await expect(dialog.getByRole("textbox", { name: "master" })).toHaveValue(
    "mymaster",
  );
});
