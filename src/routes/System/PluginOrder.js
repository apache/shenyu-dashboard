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

import React from "react";
import Radio from "@douyinfe/semi-ui/lib/es/radio";
import Tag from "@douyinfe/semi-ui/lib/es/tag";
import Form from "../../components/ui/Form";
import Input from "../../components/ui/Input";
import InputNumber from "../../components/ui/InputNumber";
import { getIntlContent as t } from "../../utils/IntlUtils";
import { orderFields, orderError, loadScope } from "../../utils/pluginOrder";
import { getAllPlugins, getAllNamespacePlugins } from "../../services/api";

export function hasAnchors(plugin) {
  const { sortAfter, sortBefore } = orderFields(plugin, true);
  return plugin.sort === 0 && Boolean(sortAfter.length || sortBefore.length);
}

export function OrderBadge({ plugin }) {
  const { sortAfter, sortBefore } = orderFields(plugin, true);
  if (plugin.sort !== 0) return <Tag color="teal">{plugin.sort}</Tag>;
  return (
    <>
      {sortAfter.length > 0 && (
        <Tag color="blue">
          {t("SHENYU.ORDER.AFTER")} {sortAfter.join(", ")}
        </Tag>
      )}
      {sortBefore.length > 0 && (
        <Tag color="green">
          {t("SHENYU.ORDER.BEFORE")} {sortBefore.join(", ")}
        </Tag>
      )}
    </>
  );
}

export function scopeFor({ namespaceId }, namespace) {
  if (!namespace) return loadScope(getAllPlugins);
  return namespaceId
    ? loadScope(getAllNamespacePlugins, { namespaceId })
    : null;
}

export default function PluginOrder({
  plugin,
  layout,
  anchored,
  onMode,
  scope,
}) {
  const { form } = plugin;
  const initial = orderFields(plugin, true);
  const validate = async () => {
    const values = form.getFieldsValue();
    const candidate = { name: values.name, ...orderFields(values, anchored) };
    const error =
      orderError(candidate, anchored) ||
      orderError(candidate, anchored, await scope);
    if (error)
      throw new Error([t(error.key), ...(error.names || [])].join(" "));
  };
  const rules = [{ validator: validate }];
  return (
    <>
      <Form.Item label={t("SHENYU.ORDER.MODE")} {...layout}>
        <Radio.Group
          value={anchored ? "anchor" : "manual"}
          onChange={(event) => {
            form.setFieldsValue({
              sort: undefined,
              sortAfter: "",
              sortBefore: "",
            });
            onMode(event.target.value === "anchor");
          }}
        >
          <Radio value="manual">{t("SHENYU.ORDER.MANUAL")}</Radio>
          <Radio value="anchor">{t("SHENYU.ORDER.ANCHOR")}</Radio>
        </Radio.Group>
      </Form.Item>
      {anchored ? (
        ["sortAfter", "sortBefore"].map((key, index) => (
          <Form.Item
            key={key}
            label={t(index ? "SHENYU.ORDER.BEFORE" : "SHENYU.ORDER.AFTER")}
            {...layout}
          >
            {form.getFieldDecorator(key, {
              initialValue: initial[key].join(", "),
              rules: index ? [] : rules,
            })(<Input placeholder={t("SHENYU.ORDER.NAMES")} />)}
          </Form.Item>
        ))
      ) : (
        <Form.Item key="sort" label={t("SHENYU.PLUGIN.SORT")} {...layout}>
          {form.getFieldDecorator("sort", {
            initialValue: plugin.sort || undefined,
            rules,
          })(<InputNumber min={1} style={{ width: "100%" }} />)}
        </Form.Item>
      )}
    </>
  );
}
