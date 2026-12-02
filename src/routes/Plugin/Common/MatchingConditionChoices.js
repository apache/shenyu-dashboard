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

import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import Button from "@douyinfe/semi-ui/lib/es/button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import { fetchMatchingConditions } from "../../../services/api";
import { getIntlContent } from "../../../utils/IntlUtils";
import { FIXED_PARAM_TYPES } from "../../../utils/conditionDraft";

const Catalog = createContext(null);

function ignoresName(type, descriptor) {
  return typeof descriptor?.paramNameRequired === "boolean"
    ? !descriptor.paramNameRequired
    : FIXED_PARAM_TYPES.includes(type);
}

export function changeCondition(condition, field, value, descriptor) {
  const next = { ...condition, [field]: value };
  if (field !== "paramType" || value === condition.paramType) return next;
  const fixed = ignoresName(value, descriptor);
  if (fixed) {
    // Only a custom gateway can supply a matcher for an unregistered type.
    // Such a matcher may read an existing non-placeholder field name.
    const customName =
      descriptor?.runtimeRegistered === false && condition.paramName?.trim();
    next.paramName = customName ? condition.paramName : "/";
  } else if (FIXED_PARAM_TYPES.includes(condition.paramType))
    next.paramName = "";
  // Keep the comparison text; changing a source must not rewrite the operator's meaning.
  const compatible = descriptor
    ? descriptor.operatorIds.includes(condition.operator)
    : legacyOperatorAllowed(value, condition.operator);
  if (!compatible || !condition.operator) {
    if (value === "uri") next.operator = "pathPattern";
    else if (value === "req_method") next.operator = "=";
    else next.operator = "";
  }
  return next;
}

// The backend may be older than the dashboard. Only enable the adapter for
// a complete v1 response; conditions remain owned by the enclosing form.
function readCatalog(response) {
  const data = response?.data;
  if (
    response?.code !== 200 ||
    data?.version !== "1" ||
    !Array.isArray(data.sources) ||
    !Array.isArray(data.operators) ||
    !data.sources.length ||
    !data.operators.length ||
    !data.operators.every(
      (operator) =>
        typeof operator?.id === "string" &&
        typeof operator.displayKey === "string",
    ) ||
    !data.sources.every(
      (source) =>
        typeof source?.id === "string" &&
        typeof source.displayKey === "string" &&
        Array.isArray(source.operatorIds) &&
        source.operatorIds.every((id) => typeof id === "string"),
    )
  ) {
    return null;
  }
  return data;
}

export function MatchingConditionCatalog({ namespaceId, children }) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let current = true;
    fetchMatchingConditions().then(
      (response) => {
        if (current) setLoaded({ namespaceId, catalog: readCatalog(response) });
      },
      () => {
        if (current) setLoaded(null);
      },
    );
    return () => {
      current = false;
    };
  }, [namespaceId]);
  return (
    <Catalog.Provider
      value={loaded?.namespaceId === namespaceId ? loaded?.catalog : null}
    >
      {children}
    </Catalog.Provider>
  );
}

// Admin v1 returns up to four field diagnostics in its error envelope.
export function conditionErrorsFor(message, rows) {
  const errors = new Map();
  const prefix = "Matching condition validation failed: ";
  if (typeof message !== "string" || !message.startsWith(prefix)) return errors;
  for (const entry of message.slice(prefix.length).split(", ").slice(0, 4)) {
    const match =
      /^conditions\[(\d+)\]\.(paramType|operator|paramName|paramValue)=([A-Z_]{1,64})$/.exec(
        entry,
      );
    const row = match && rows[Number(match[1])];
    if (row)
      errors.set(row, [
        ...(errors.get(row) || []),
        { field: match[2], code: match[3] },
      ]);
  }
  return errors;
}

export function ConditionErrors({ errors }) {
  if (!errors?.length) return null;
  return (
    <div role="alert">
      {errors.map(({ field, code }) => (
        <div key={field + code}>
          {getIntlContent(`SHENYU.CONDITION.ERROR_FIELD.${field}`, field)} —{" "}
          {getIntlContent(`SHENYU.CONDITION.ERROR.${code}`, code)}
        </div>
      ))}
    </div>
  );
}

function dictionaryOptions(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.map(({ dictValue, dictName }) => ({
    value: dictValue,
    label: dictName,
  }));
}

function includeStored(options, value) {
  return value && !options.some((option) => option.value === value)
    ? [...options, { value, label: value }]
    : options;
}

function legacyOperatorAllowed(source, value) {
  if (source === "req_method") return value === "=";
  if (value === "pathPattern") return source === "uri";
  if (value === "isBlank")
    return ["post", "query", "header", "cookie"].includes(source);
  if (["TimeBefore", "TimeAfter"].includes(value))
    return !["uri", "host", "ip", "cookie", "domain"].includes(source);
  return true;
}

function legacyOperatorOptions(entries, source) {
  return dictionaryOptions(entries).filter(({ value }) =>
    legacyOperatorAllowed(source, value),
  );
}

function renderOptions(options) {
  return options.map(({ value, label }) => (
    <Select.Option key={value} value={value}>
      {label}
    </Select.Option>
  ));
}

// Semi Select forwards aria-labelledby to its focusable combobox.
function LabeledSelect({ label, ...props }) {
  const labelId = useId();
  return (
    <>
      <span hidden id={labelId}>
        {label}
      </span>
      <Select aria-labelledby={labelId} {...props} />
    </>
  );
}

export function ConditionSourceSelect({ condition, dictionary, onChange }) {
  const catalog = useContext(Catalog);
  const [pending, setPending] = useState(null);
  const value = condition.paramType;
  const options = dictionaryOptions(dictionary);
  function selectSource(id) {
    const descriptor = catalog?.sources.find((source) => source.id === id);
    const next = changeCondition(condition, "paramType", id, descriptor);
    const removesName =
      condition.paramName &&
      condition.paramName !== "/" &&
      condition.paramName !== next.paramName;
    const untouchedPath =
      condition.paramType === "uri" &&
      condition.operator === "pathPattern" &&
      !condition.paramValue;
    const changesOperator =
      !untouchedPath &&
      condition.operator &&
      condition.operator !== next.operator;
    if (removesName || changesOperator) {
      setPending({ condition, id, descriptor, catalog });
    } else {
      setPending(null);
      onChange(id, descriptor);
    }
  }
  const confirm = pending?.condition === condition &&
    pending.catalog === catalog && (
      <div>
        <div role="status">
          {getIntlContent("SHENYU.CONDITION.CONFIRM_SOURCE")}
        </div>
        <Button
          htmlType="button"
          onClick={() => {
            onChange(pending.id, pending.descriptor);
            setPending(null);
          }}
        >
          {getIntlContent("SHENYU.CONDITION.APPLY_SOURCE")}
        </Button>
        <Button htmlType="button" onClick={() => setPending(null)}>
          {getIntlContent("SHENYU.COMMON.CALCEL")}
        </Button>
      </div>
    );
  if (!catalog)
    return (
      <>
        <LabeledSelect
          label={getIntlContent("SHENYU.CONDITION.SOURCE")}
          value={value}
          onChange={selectSource}
        >
          {renderOptions(includeStored(options, value))}
        </LabeledSelect>
        {confirm}
      </>
    );
  const common = [];
  const advanced = [];
  catalog.sources.forEach((source) => {
    const entry = options.find((option) => option.value === source.id);
    const label = getIntlContent(source.displayKey, entry?.label || source.id);
    // The guided editor keeps client host in advanced choices and request domain in common choices.
    const group =
      source.runtimeRegistered &&
      source.status === "SUPPORTED" &&
      source.id !== "host"
        ? common
        : advanced;
    group.push({ value: source.id, label });
  });
  includeStored(options, value).forEach((option) => {
    if (!catalog.sources.some((source) => source.id === option.value)) {
      advanced.push({
        ...option,
        label: `${option.label} (${getIntlContent("SHENYU.CONDITION.NO_METADATA")})`,
      });
    }
  });
  return (
    <>
      <LabeledSelect
        label={getIntlContent("SHENYU.CONDITION.SOURCE")}
        value={value}
        onChange={selectSource}
      >
        {renderOptions(common)}
        {advanced.length > 0 && (
          <Select.OptGroup label={getIntlContent("SHENYU.CONDITION.ADVANCED")}>
            {renderOptions(advanced)}
          </Select.OptGroup>
        )}
      </LabeledSelect>
      {confirm}
    </>
  );
}

export function ConditionOperatorSelect({
  source,
  value,
  dictionary,
  onChange,
}) {
  const catalog = useContext(Catalog);
  const descriptor = catalog?.sources.find((item) => item.id === source);
  const options = descriptor
    ? descriptor.operatorIds.map((id) => {
        const metadata = catalog.operators.find((item) => item.id === id);
        const name =
          dictionary?.find((entry) => entry.dictValue === id)?.dictName || id;
        return {
          value: id,
          label:
            source === "uri" && id === "match"
              ? getIntlContent("SHENYU.CONDITION.ANT")
              : metadata
                ? getIntlContent(metadata.displayKey, name)
                : name,
        };
      })
    : legacyOperatorOptions(dictionary, source);
  const advanced = descriptor
    ? options.filter(
        (option) =>
          option.value === "regex" ||
          catalog.operators.some(
            (operator) =>
              operator.id === option.value && operator.status === "ADVANCED",
          ),
      )
    : [];
  return (
    <LabeledSelect
      label={getIntlContent("SHENYU.CONDITION.OPERATOR")}
      value={value}
      onChange={onChange}
    >
      {renderOptions(options.filter((option) => !advanced.includes(option)))}
      {value && !options.some((option) => option.value === value) && (
        <Select.Option key={value} value={value}>
          {value}
        </Select.Option>
      )}
      {advanced.length > 0 && (
        <Select.OptGroup
          label={getIntlContent("SHENYU.CONDITION.ADVANCED_OPERATORS")}
        >
          {renderOptions(advanced)}
        </Select.OptGroup>
      )}
    </LabeledSelect>
  );
}

export function ConditionNameField({ condition, onChange }) {
  const catalog = useContext(Catalog);
  const source = catalog?.sources.find(
    (item) => item.id === condition.paramType,
  );
  const fixed = ignoresName(condition.paramType, source);
  const needsPlaceholder = fixed && !condition.paramName?.trim();
  const editable = !fixed || source?.runtimeRegistered === false;
  if (!editable && !needsPlaceholder) return null;
  return (
    <div>
      {editable && (
        <Input
          allowClear
          aria-label={getIntlContent("SHENYU.CONDITION.FIELD_NAME")}
          value={condition.paramName}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {needsPlaceholder && (
        <Button htmlType="button" onClick={() => onChange("/")}>
          {getIntlContent("SHENYU.CONDITION.USE_PLACEHOLDER")}
        </Button>
      )}
    </div>
  );
}

export function ConditionTextValue({ condition, onChange }) {
  const catalog = useContext(Catalog);
  const listId = useId();
  const source = catalog?.sources.find(
    (item) => item.id === condition.paramType,
  );
  const example =
    Array.isArray(source?.examples) &&
    source.examples.find((item) => item?.operatorId === condition.operator);
  const methodPicker =
    source?.valueType === "HTTP_METHOD" && condition.operator === "=";
  return (
    <>
      <Input
        allowClear
        aria-label={getIntlContent("SHENYU.CONDITION.VALUE")}
        list={methodPicker ? listId : undefined}
        placeholder={example?.paramValue}
        value={condition.paramValue}
        onChange={(event) => onChange(event.target.value)}
      />
      {methodPicker && (
        <datalist id={listId}>
          {[
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "HEAD",
            "OPTIONS",
            "TRACE",
            "CONNECT",
          ].map((method) => (
            <option key={method} value={method}>
              {method}
            </option>
          ))}
        </datalist>
      )}
    </>
  );
}
