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

import { buildEnvironmentHost, isValidHttpUrl } from "./UrlUtils";

const javascriptScheme = ["java", "script"].join("");

it.each([
  [
    "http://dev.example.test:8080/api?name=value",
    "http://dev.example.test:8080",
  ],
  ["https://api.example.test/v1", "https://api.example.test"],
  [
    "https://user:secret@api.example.test:9443/path",
    "https://api.example.test:9443",
  ],
])("builds the environment host from %s", (addressUrl, expected) => {
  expect(buildEnvironmentHost(addressUrl)).toBe(expected);
});

it.each([
  "http://api.example.test",
  "https://api.example.test:8080/path?x=1",
  "http://127.0.0.1:9095",
  "https://bücher.example",
])("accepts %s as an HTTP address", (value) => {
  expect(isValidHttpUrl(value)).toBe(true);
});

it.each([
  ["empty", ""],
  ["blank", "   "],
  ["relative", "/api/example"],
  ["javascript", `${javascriptScheme}:alert(1)`],
  ["data", "data:text/html,<script>alert(1)</script>"],
  ["file", "file:///etc/passwd"],
  ["ftp", "ftp://example.test/file"],
  ["malformed", "http://"],
])("rejects %s values", (label, value) => {
  expect(isValidHttpUrl(value)).toBe(false);
});

it.each([undefined, null, 0, 42, {}, []])(
  "rejects the non-string value %p",
  (value) => {
    expect(isValidHttpUrl(value)).toBe(false);
  },
);
