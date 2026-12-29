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

import Button from "@douyinfe/semi-ui/lib/es/button";
import Col from "@douyinfe/semi-ui/lib/es/grid/col";
import Empty from "@douyinfe/semi-ui/lib/es/empty";
import Row from "@douyinfe/semi-ui/lib/es/grid/row";
import Tabs from "@douyinfe/semi-ui/lib/es/tabs";
import Typography from "@douyinfe/semi-ui/lib/es/typography";
import React, {
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import ReactJson from "@microlink/react-json-view";
import Form from "../../../components/ui/Form";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import Icon from "../../../components/ui/ResourceIcon";
import { message } from "../../../components/ui/feedback";
import fetch from "../../../utils/fetch";
import {
  createOrUpdateMockRequest,
  deleteMockRequest,
  getApiMockRequest,
  sandboxProxyGateway,
} from "../../../services/api";
import ApiContext from "./ApiContext";
import HeadersEditor from "./HeadersEditor";
import { getIntlContent } from "../../../utils/IntlUtils";
import AuthButton from "../../../utils/AuthButton";
import { Method } from "./globalData";
import { buildEnvironmentHost, isValidHttpUrl } from "../../../utils/UrlUtils";

const { Title, Text, Paragraph } = Typography;
const { TabPane } = Tabs;
const FormItem = Form.Item;
const JSON_CONTENT_TYPE = "application/json";
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";

// The form owns the composed URL; the two controls edit its origin and path.
const RequestAddress = forwardRef(
  ({ initialValue, envProps, onAddressChange, onChange }, ref) => {
    const environmentLabelId = useId();
    return (
      <div ref={ref} style={{ display: "flex", gap: 8 }}>
        <span id={environmentLabelId} hidden>
          {getIntlContent("SHENYU.COMMON.MAX.ENVIRONMENT")}
        </span>
        <Select
          aria-labelledby={environmentLabelId}
          style={{ width: "40%" }}
          value={initialValue.envId}
          onChange={(envId) => {
            const host = buildEnvironmentHost(
              Object.values(envProps)[envId].addressUrl,
            );
            onAddressChange({ ...initialValue, host, envId });
            onChange(`${host}${initialValue.url ?? ""}`);
          }}
        >
          {Object.values(envProps).map((env, index) => (
            <Select.Option key={index} value={index}>
              {`${env.envLabel} - ${env.addressUrl}`}
            </Select.Option>
          ))}
        </Select>
        <Input
          allowClear
          aria-label={getIntlContent("SHENYU.DOCUMENT.APIDOC.APIPATH")}
          style={{ flex: 1, minWidth: 0 }}
          value={initialValue.url || ""}
          onChange={(event) => {
            const url = event.target.value;
            onAddressChange({ ...initialValue, url });
            onChange(`${initialValue.host ?? ""}${url}`);
          }}
        />
      </div>
    );
  },
);
RequestAddress.displayName = "RequestAddress";

const safeParse = (str, fallback) => {
  try {
    // JSON.parse(null) and JSON.parse("null") succeed and yield null
    return JSON.parse(str) ?? fallback;
  } catch (e) {
    return fallback;
  }
};

const objectToArray = (obj) => {
  return Object.keys(obj ?? {}).map((key, index) => ({
    index,
    key,
    value: obj[key],
  }));
};

const parseMockRows = (value) => {
  const parsed = safeParse(value, []);
  if (Array.isArray(parsed)) {
    return parsed.filter((row) => row && typeof row === "object");
  }
  // Older mocks stored headers and query parameters as JSON objects.
  return typeof parsed === "object" ? objectToArray(parsed) : [];
};

const isContentType = ({ key }) => /^content-type$/i.test(key);

const getSavedParamTab = (headers, query, body, method) => {
  // Both panes are saved. The last Content-Type wins on submit.
  const contentType = headers.filter(isContentType).pop()?.value;
  const mediaType = String(contentType ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (mediaType === FORM_CONTENT_TYPE) return "2";
  if (mediaType === JSON_CONTENT_TYPE) return "1";

  const queryOnly =
    method === "GET" &&
    query.some(({ key }) => key) &&
    Object.keys(body).length === 0;
  return queryOnly ? "2" : "1";
};

const arrayToObject = (arr) => {
  return (arr ?? []).reduce((acc, curr) => {
    if (curr.key) {
      acc[curr.key] = curr.value;
    }
    return acc;
  }, {});
};

const getHeadersForTab = (key, headers = []) => {
  const value = key === "1" ? JSON_CONTENT_TYPE : FORM_CONTENT_TYPE;
  if (!headers.some(isContentType)) {
    return [...headers, { index: headers.length, key: "Content-Type", value }];
  }
  return headers.map((row) =>
    isContentType(row) ? { ...row, key: "Content-Type", value } : row,
  );
};

const FCForm = forwardRef(({ form, onSubmit }, ref) => {
  useImperativeHandle(
    ref,
    () => ({
      form,
    }),
    [form],
  );

  const {
    apiDetail,
    apiMock,
    apiData: { envProps = [] },
  } = useContext(ApiContext);
  const [questJson, setRequestJson] = useState(safeParse(apiMock.body, {}));
  const [initialValue, setInitialValue] = useState({
    id: apiMock.id,
    apiId: apiDetail.id,
    host: apiMock.host,
    port: apiMock.port,
    url: apiMock.url,
    pathVariable: apiMock.pathVariable,
    query: apiMock.query,
    header: apiMock.header || null,
    body: apiMock.body,
    envId: undefined,
  });
  const [activeKey, setActiveKey] = useState("1");

  useEffect(() => {
    // a saved mock may store the whole url: split it into the origin/path pair the form edits
    const savedUrl = isValidHttpUrl(apiMock.url) ? new URL(apiMock.url) : null;
    const host = savedUrl ? buildEnvironmentHost(apiMock.url) : apiMock.host;
    const path = savedUrl
      ? `${savedUrl.pathname}${savedUrl.search}`
      : apiMock.url;
    const headerRows = parseMockRows(apiMock.header);
    const queryRows = parseMockRows(apiMock.query);
    const body = safeParse(apiMock.body, {});
    const tab = getSavedParamTab(
      headerRows,
      queryRows,
      body,
      Method[apiDetail.httpMethod],
    );
    const header = JSON.stringify(
      apiMock.header ? headerRows : getHeadersForTab(tab),
    );
    const query = JSON.stringify(queryRows);
    setActiveKey(tab);
    setRequestJson(body);
    setInitialValue({
      id: apiMock.id,
      apiId: apiDetail.id,
      host,
      port: apiMock.port,
      url: path || apiDetail.apiPath,
      pathVariable: apiMock.pathVariable,
      query,
      header,
      body: apiMock.body,
      envId: undefined,
    });
    // reset by apiMock identity: equal-looking values must still clear the form
    form.setFieldsValue({ headers: header, querys: query });
    form.resetFields(["requestUrl"]);
    const restoredPath = path || apiDetail.apiPath;
    if (host && restoredPath) {
      form.setFieldsValue({ requestUrl: `${host}${restoredPath}` });
    }
  }, [apiMock]);

  useEffect(() => {
    form.setFieldsValue({ httpMethod: Method?.[apiDetail.httpMethod] });
  }, [apiDetail.httpMethod]);

  useEffect(() => {
    setInitialValue((prev) => ({
      ...prev,
      id: prev.apiId === apiDetail.id ? prev.id : null,
      // keep the url restored from a saved mock when the API has not changed
      url: prev.apiId === apiDetail.id ? prev.url : apiDetail.apiPath,
      apiId: apiDetail.id,
    }));
  }, [apiDetail.id, apiDetail.apiPath]);

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFieldsAndScroll((errors, values) => {
      if (!errors) {
        // the sandbox only consumes bizParam: merge query rows when that tab is active
        const queryParams = arrayToObject(safeParse(values.querys, []));
        onSubmit({
          ...values,
          bizParam:
            activeKey === "2" ? { ...questJson, ...queryParams } : questJson,
        });
      }
    });
  };

  const updateJson = (obj) => {
    setRequestJson(obj.updated_src);
  };

  const handlerSaveOrUpdate = async () => {
    form.validateFieldsAndScroll(async (errors) => {
      if (!errors) {
        const fields = form.getFieldsValue();
        let requestUrl = fields.requestUrl;
        const url = new URL(requestUrl);
        const params = {
          ...initialValue,
          apiId: apiDetail.id,
          // store origin + path so the form can reload them in its own format
          host: `${url.protocol}//${url.host}`,
          port: url.port,
          url: `${url.pathname}${url.search}`,
          header: fields.headers,
          query: fields.querys,
          body: JSON.stringify(questJson),
          pathVariable: "",
        };
        let rs = await createOrUpdateMockRequest(params);
        if (rs.code !== 200) {
          message.error(rs.message);
        } else {
          const {
            code,
            message: msg,
            data,
          } = await getApiMockRequest(apiDetail.id);
          if (code !== 200) {
            message.error(msg);
            return;
          }
          message.success(rs.message);
          setInitialValue((prev) => ({ ...prev, id: data.id }));
        }
      }
    });
  };

  const handlerDelete = async () => {
    if (initialValue.id) {
      let rs = await deleteMockRequest(initialValue.id);
      if (rs.code !== 200) {
        // keep the form and mock id so the deletion can be retried
        message.error(rs.message);
        return;
      }
      message.success(rs.message);
    }
    resetContext();
  };

  const resetContext = () => {
    setInitialValue({
      id: null,
      apiId: apiDetail.id,
      host: undefined,
      port: null,
      url: null,
      pathVariable: null,
      query: null,
      header: null,
      body: null,
      envId: null,
    });
    setRequestJson({});
    form.resetFields(["requestUrl"]);
    // set the fields explicitly: state-dependent effects do not re-run on null -> null
    form.setFieldsValue({
      headers: JSON.stringify(getHeadersForTab(activeKey)),
      querys: "[]",
    });
  };

  const changeParamTab = (key) => {
    setActiveKey(key);
    const headers = parseMockRows(form.getFieldValue("headers"));
    form.setFieldsValue({
      headers: JSON.stringify(getHeadersForTab(key, headers)),
    });
  };

  return (
    <Form onSubmit={handleSubmit}>
      <Title heading={4}>
        {getIntlContent("SHENYU.DOCUMENT.APIDOC.INFO.REQUEST.INFORMATION")}
      </Title>
      <FormItem label={getIntlContent("SHENYU.DOCUMENT.APIDOC.INFO.ADDRESS")}>
        {form.getFieldDecorator("requestUrl", {
          initialValue: initialValue.url || "",
          rules: [
            {
              type: "string",
              required: true,
              validator: (_, value, callback) => {
                if (!isValidHttpUrl(value)) {
                  callback(
                    getIntlContent(
                      "SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.ADDRESS.VALIDATE",
                    ),
                  );
                  return;
                }
                callback();
              },
            },
          ],
        })(
          <RequestAddress
            initialValue={initialValue}
            envProps={envProps}
            onAddressChange={setInitialValue}
          />,
        )}
      </FormItem>

      <FormItem
        label={getIntlContent("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.HEADER")}
      >
        {form.getFieldDecorator("headers", {
          initialValue: initialValue.header,
          rules: [],
        })(
          <HeadersEditor
            buttonText={getIntlContent(
              "SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.ADD.HEADER",
            )}
            mockId={apiMock.id}
          />,
        )}
      </FormItem>

      <FormItem label={getIntlContent("SHENYU.COMMON.HTTP.METHOD")}>
        {form.getFieldDecorator("httpMethod", {
          initialValue: Method?.[apiDetail.httpMethod],
          rules: [{ type: "string", required: true }],
        })(<Input allowClear readOnly={true} />)}
      </FormItem>
      <FormItem
        label={getIntlContent("SHENYU.DOCUMENT.APIDOC.INFO.REQUEST.PARAMETERS")}
        required
      />

      <Tabs activeKey={activeKey} onChange={(key) => changeParamTab(key)}>
        <Tabs.TabPane
          tab={
            <>
              <Icon type="file-text" />
              {getIntlContent("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.BODY")}
            </>
          }
          itemKey="1"
        >
          <Row gutter={16}>
            <Col span={14}>
              <ReactJson
                src={questJson}
                theme="monokai"
                displayDataTypes={false}
                name={false}
                onAdd={updateJson}
                onEdit={updateJson}
                onDelete={updateJson}
                style={{ borderRadius: 4, padding: 16 }}
              />
            </Col>
          </Row>
        </Tabs.TabPane>

        <Tabs.TabPane
          tab={
            <>
              <Icon type="file-text" />
              {getIntlContent("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.QUERY")}
            </>
          }
          itemKey="2"
        >
          <FormItem>
            {form.getFieldDecorator("querys", {
              initialValue: initialValue.query || "[]",
              rules: [],
            })(
              <HeadersEditor
                buttonText={getIntlContent(
                  "SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.ADD.QUERY",
                )}
                mockId={apiMock.id}
              />,
            )}
          </FormItem>
        </Tabs.TabPane>
      </Tabs>

      <AuthButton perms="document:apirun:send">
        <FormItem label=" " colon={false}>
          <Button htmlType="submit" type="primary">
            {getIntlContent("SHENYU.DOCUMENT.APIDOC.INFO.SEND.REQUEST")}
          </Button>

          <Button onClick={handlerSaveOrUpdate}>
            {getIntlContent("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.SAVE")}
          </Button>

          <Button onClick={handlerDelete}>
            {getIntlContent("SHENYU.DOCUMENT.APIDOC.DEBUG.MOCK.RESET")}
          </Button>
        </FormItem>
      </AuthButton>
    </Form>
  );
});

const EnhancedFCForm = Form.create()(FCForm);

function ApiDebug() {
  const {
    apiDetail: { id },
  } = useContext(ApiContext);
  const [responseInfo, setResponseInfo] = useState({});
  const [activeKey, setActiveKey] = useState("2");
  const formRef = useRef();
  const requestIdRef = useRef(0);

  const handleSubmit = async (values) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const { headers, requestUrl, ...params } = values;
    params.headers = arrayToObject(safeParse(headers, []));
    params.requestUrl = requestUrl;
    // sandbox proxy responses carry custom headers, so use raw fetch instead of utils/request
    fetch(sandboxProxyGateway(), {
      method: "POST",
      headers: {
        "X-Access-Token": sessionStorage.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
    })
      .then(async (response) => {
        const textData = await response.text();
        if (requestId !== requestIdRef.current) return;
        let jsonData = null;
        let type = "text";
        try {
          jsonData = JSON.parse(textData);
          type = "json";
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error(e);
        }
        setResponseInfo({
          "sandbox-params": response.headers.get("sandbox-params"),
          "sandbox-beforesign": response.headers.get("sandbox-beforesign"),
          "sandbox-sign": response.headers.get("sandbox-sign"),
          body:
            jsonData !== null && typeof jsonData === "object"
              ? jsonData
              : textData,
          bodyType: type,
        });
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        message.error(
          getIntlContent("SHENYU.DOCUMENT.APIDOC.IMPORT.SWAGGER.NETWORK.ERROR"),
        );
      });
  };

  useEffect(() => {
    setResponseInfo({});
    setActiveKey("2");
  }, [id]);

  // A pending request can reject before passive cleanup runs.
  useLayoutEffect(() => {
    return () => {
      requestIdRef.current += 1;
    };
  }, [id]);

  return (
    <>
      <EnhancedFCForm wrappedComponentRef={formRef} onSubmit={handleSubmit} />
      <Tabs
        type="card"
        activeKey={activeKey}
        onChange={(key) => setActiveKey(key)}
      >
        <TabPane
          tab={getIntlContent(
            "SHENYU.DOCUMENT.APIDOC.INFO.REQUEST.INFORMATION",
          )}
          itemKey="1"
        >
          {Object.keys(responseInfo).length ? (
            <>
              <Paragraph>
                <Text strong>
                  {getIntlContent(
                    "SHENYU.DOCUMENT.APIDOC.CONTENTS.TO.BE.SIGNED",
                  )}
                </Text>
                <br />
                <Text code>
                  {responseInfo["sandbox-beforesign"] || "undefined"}
                </Text>
              </Paragraph>
              <Paragraph>
                <Text strong>
                  {getIntlContent("SHENYU.DOCUMENT.APIDOC.SIGNATURE")}
                </Text>
                <br />
                <Text code>{responseInfo["sandbox-sign"] || "undefined"}</Text>
              </Paragraph>
            </>
          ) : (
            <Empty description={false} />
          )}
        </TabPane>
        <TabPane
          tab={getIntlContent("SHENYU.DOCUMENT.APIDOC.INFO.REQUEST.RESULTS")}
          itemKey="2"
        >
          {responseInfo.bodyType === "json" &&
          responseInfo.body !== null &&
          typeof responseInfo.body === "object" ? (
            <ReactJson src={responseInfo.body} name={false} />
          ) : responseInfo.body !== undefined && responseInfo.body !== null ? (
            // JSON primitives and non-JSON upstream bodies render as text only
            <pre style={{ whiteSpace: "pre-wrap", wordWrap: "break-word" }}>
              {String(responseInfo.body)}
            </pre>
          ) : (
            <Empty description={false} />
          )}
        </TabPane>
      </Tabs>
    </>
  );
}

export default ApiDebug;
