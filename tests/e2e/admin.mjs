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

import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test as base } from "@playwright/test";

const exec = promisify(execFile);
const image =
  "ghcr.io/apache/shenyu/admin:617d586506c159e38305bb0b8712beaa1fc53a51@sha256:b8ac96338eae7632e93917af3bc3988d750de7d73a4dcbc95b2673395781c279";

async function adminURL({ sessionLifetimeMs }, use, testInfo) {
  // Admin's H2 profile initializes the account and default namespace on startup.
  const { stdout } = await exec(
    "docker",
    [
      "create",
      "--publish=127.0.0.1::9095",
      "--cpus=2",
      "--memory=1g",
      "--env=ADMIN_JVM=-Xms128m -Xmx512m -XX:ActiveProcessorCount=2",
      "--env=SPRING_PROFILES_ACTIVE=h2",
      "--env=SHENYU_JWT_SECRETKEY",
      "--env=SHENYU_SYNC_WEBSOCKET_TOKEN",
      // The pinned Admin adds expired-seconds to System.currentTimeMillis().
      ...(sessionLifetimeMs
        ? [`--env=SHENYU_JWT_EXPIREDSECONDS=${sessionLifetimeMs}`]
        : []),
      // The image puts the working directory ahead of its jars on the classpath.
      `--mount=type=bind,src=${path.resolve("dist")},dst=/opt/shenyu-admin/static,readonly`,
      image,
    ],
    {
      // The first run also pulls the image.
      timeout: 15 * 60_000,
      env: {
        ...process.env,
        SHENYU_JWT_SECRETKEY: randomBytes(32).toString("hex"),
        SHENYU_SYNC_WEBSOCKET_TOKEN: randomBytes(32).toString("hex"),
      },
    },
  );
  const id = stdout.trim();
  try {
    await exec("docker", ["start", id]);
    const port = await exec("docker", ["port", id, "9095/tcp"]);
    const url = `http://${port.stdout.trim()}`;
    await expect
      .poll(
        async () => {
          try {
            const response = await fetch(`${url}/actuator/health`, {
              signal: AbortSignal.timeout(3000),
            });
            return response.ok
              ? (await response.json()).status
              : response.status;
          } catch (error) {
            return error.message;
          }
        },
        { message: "Waiting for ShenYu Admin", timeout: 120_000 },
      )
      .toBe("UP");
    await use(url);
  } finally {
    try {
      const logs = await exec("docker", ["logs", "--tail=500", id]);
      await writeFile(
        testInfo.outputPath("admin.log"),
        logs.stdout + logs.stderr,
      );
    } finally {
      await exec("docker", ["rm", "--force", id]);
    }
  }
}

export const test = base.extend({
  sessionLifetimeMs: [undefined, { option: true }],
  baseURL: [adminURL, { timeout: 18 * 60_000 }],
});
