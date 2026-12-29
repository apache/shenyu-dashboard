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
import { fireEvent, render, screen } from "@testing-library/react";
import ImportConditionsModal from "./ImportConditionsModal";
import { initIntl } from "../../../utils/IntlUtils";

beforeEach(() => initIntl("en-US"));

function createModal() {
  const onApply = jest.fn();
  const onCancel = jest.fn();
  const component = new ImportConditionsModal({ onApply, onCancel });
  component.setState = (update) => {
    const next =
      typeof update === "function" ? update(component.state) : update;
    component.state = { ...component.state, ...next };
  };
  return { component, onApply, onCancel };
}

it("selects the path and method after parsing", () => {
  const { component } = createModal();
  component.setState({ text: "curl 'https://api.example.com/orders/123'" });
  component.handleParse();
  expect(component.state.selected).toEqual(["path", "method"]);
  expect(component.state.drafts).toHaveLength(3);
});

it("reviews one path scope at a time and resets it when the path or sample changes", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  const input = screen.getByLabelText("Request sample");
  const parse = screen.getByRole("button", { name: "Parse" });
  fireEvent.change(input, {
    target: { value: "curl 'https://api.example.com/orders/123?tenant=gray'" },
  });
  fireEvent.click(parse);
  const path = screen.getByRole("checkbox", { name: "Request path" });
  const exact = () => screen.getByRole("radio", { name: /\/orders\/123/ });
  expect(exact().checked).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: "Query tenant" }));
  fireEvent.click(screen.getByRole("radio", { name: /\/orders\/\{id\}/ }));
  expect(screen.getByText("uri pathPattern / /orders/{id}")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: /\/orders\/\*\*/ }));
  expect(screen.getByText("uri match / /orders/**")).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "Query tenant" }).checked).toBe(
    true,
  );
  expect(onApply).not.toHaveBeenCalled();

  fireEvent.click(path);
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.click(path);
  expect(exact().checked).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: /\/orders\/\*\*/ }));
  fireEvent.click(parse);
  expect(exact().checked).toBe(true);
  fireEvent.change(input, {
    target: { value: "curl https://api.example.com/users/7" },
  });
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.click(parse);
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    { paramType: "uri", operator: "=", paramName: "/", paramValue: "/users/7" },
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
  ]);
});

it("omits a deselected directory scope from the Chinese import dialog", () => {
  initIntl("zh-CN");
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("请求示例"), {
    target: { value: "curl https://api.example.com/orders/123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "解析" }));
  fireEvent.click(screen.getByRole("radio", { name: /目录及其所有子路径/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: "请求路径" }));
  fireEvent.click(screen.getByRole("button", { name: "应用所选条件" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
  ]);
});

it("keeps the raw path when a pattern could change its meaning", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: "GET /files/a%2Fb HTTP/1.1\nHost: example.com\n\n" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByRole("radio")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ operator: "=", paramValue: "/files/a%2Fb" }),
    expect.objectContaining({ paramType: "req_method" }),
  ]);
});

it("applies only the conditions the user kept selected", () => {
  const { component, onApply } = createModal();
  component.setState({
    text: "curl 'https://api.example.com/orders?tenant=gray'",
  });
  component.handleParse();
  component.handleToggle("query:0", true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({ paramType: "query", paramValue: "gray" }),
  ]);
});

it("does not apply when nothing is selected", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleToggle("path", false);
  component.handleToggle("method", false);
  component.handleApply();
  expect(onApply).not.toHaveBeenCalled();
});

it("warns about repeated query values and applies only the reviewed first value", () => {
  const { component, onApply } = createModal();
  component.setState({ text: "curl 'https://api.example.com/a?id=1&id=2'" });
  component.handleParse();
  expect(component.state.sample.issues).toEqual([
    expect.objectContaining({ code: "REPEATED_QUERY" }),
  ]);
  expect(component.renderIssues()).not.toBeNull();
  expect(component.state.selected).toEqual(["path", "method"]);
  const queries = component.state.drafts.filter(
    (item) => item.condition.paramType === "query",
  );
  expect(queries).toHaveLength(1);
  component.handleToggle(queries[0].key, true);
  component.handleApply();
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", operator: "=" }),
    expect.objectContaining({ paramType: "req_method" }),
    expect.objectContaining({ paramType: "query", paramValue: "1" }),
  ]);
});

it("clears the parsed state on cancel", () => {
  const { component, onCancel } = createModal();
  component.setState({ text: "curl https://api.example.com/a" });
  component.handleParse();
  component.handleCancel();
  expect(onCancel).toHaveBeenCalled();
  expect(component.state.drafts).toEqual([]);
  expect(component.state.text).toBe("");
});

it.each([
  ["--data-raw '@literal'", "POST", null],
  ["-X PATCH --data-raw '@literal'", "PATCH", null],
  ["-X POST -I -X PATCH", "PATCH", "HEAD requests are not supported"],
  [
    "-G -d a=b -X PATCH",
    "PATCH",
    "Sending data as query parameters is not supported",
  ],
  ["--max-time 2 -X PATCH", "PATCH", "Option --max-time is not supported"],
  [
    "--user-agent '-X' --request PATCH",
    "PATCH",
    "Option --user-agent is not supported",
  ],
  [
    "--referer '-X' PATCH -d status=active",
    "POST",
    "Option --referer is not supported",
  ],
  ["-O -X PATCH", "PATCH", "Writing the response to a file is not supported"],
])("imports the method for cURL %s", (options, method, warning) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl https://api.example.com/a ${options}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  if (warning) {
    expect(screen.getByText(warning)).toBeTruthy();
  } else {
    expect(
      screen.queryByText("This sample is only partly supported"),
    ).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
    expect.objectContaining({ paramType: "req_method", paramValue: method }),
  ]);
});

it.each([
  ["-I", "HEAD requests are not supported"],
  ["-G -d a=b", "Sending data as query parameters is not supported"],
  ["--data-urlencode '-X' PATCH", "URL-encoded data options are not supported"],
  ["-d @payload.txt", "Option -d reads a local file"],
  ["-X PATCH -o", "Option -o has no value"],
  ["-X POST -X", "Option -X has no value"],
  ["-X ''", 'HTTP method "" is not valid'],
])(
  "keeps the path without guessing a method for cURL %s",
  (options, warning) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl https://api.example.com/a ${options}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(screen.getByText(warning)).toBeTruthy();
    expect(screen.queryByText("HTTP method")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
    ]);
  },
);

it.each([
  ["--retry 1 -T local.txt", "--retry"],
  ["--request-target '/b?tenant=new'", "--request-target"],
  ["-dstatus=active", "-dstatus=active"],
  ["--unknown '-X' PATCH", "--unknown"],
  ["-X PATCH -XPOST", "-XPOST"],
])(
  "omits the entire draft when cURL options are unresolved: %s",
  (args, flag) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: {
        value: `curl 'https://api.example.com/a?tenant=old' -H 'X-Region: east' ${args}`,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(screen.getByText(`Option ${flag} is not supported`)).toBeTruthy();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Apply selected" }).disabled,
    ).toBe(true);
  },
);

it.each([
  ["--next", "", "GET"],
  ["-:", "-X HEAD", "HEAD"],
])(
  "imports the first cURL transfer before %s",
  (separator, options, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: {
        value: `curl ${options} 'https://api.example.com/a?tenant=first' ${separator} -X PATCH 'https://api.example.com/b?tenant=second'`,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText("Only the first cURL transfer can be imported"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Query tenant"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/a" }),
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
      expect.objectContaining({
        paramType: "query",
        paramName: "tenant",
        paramValue: "first",
      }),
    ]);
  },
);

it("does not use a cURL option argument as its request URL", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value:
        "curl --referer https://api.example.com/a --user-agent '-X' PATCH -d status=active",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("The request URL cannot be parsed")).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("HTTP method")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
  expect(onApply).not.toHaveBeenCalled();
});

it.each([
  ["--", "GET"],
  ["-d '--' --", "POST"],
  ["-X PATCH --", "PATCH"],
  ["-T ''", "GET"],
  ["--upload-file '' -d status=active", "POST"],
  ["-T '' -X PATCH", "PATCH"],
])("imports the URL and method with cURL options %s", (options, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${options} https://api.example.com/a/` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/a/" }),
    expect.objectContaining({ paramType: "req_method", paramValue: method }),
  ]);
});

it.each([
  "https://api.example.com/a/ -T local.txt",
  "--upload-file local.txt https://api.example.com",
  "-Tlocal.txt https://api.example.com/a/",
  "https://api.example.com/a/ -fsST local.txt",
  "-T local.txt -T - https://api.example.com/one/ https://api.example.com/two/",
])("omits the unresolved path when cURL uploads to a directory: %s", (args) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("cURL appends the file name to this upload URL"),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("HTTP method")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
});

it.each([
  ["-sTlocal.txt https://api.example.com/a/remote.txt", "/a/remote.txt"],
  [
    "-T - -T local.txt https://api.example.com/one/ https://api.example.com/two/",
    "/one/",
  ],
])("keeps a known upload path without guessing a method: %s", (args, path) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("Uploading a local file is not supported"),
  ).toBeTruthy();
  expect(
    screen.queryByText("cURL appends the file name to this upload URL"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: path }),
  ]);
});

it.each([
  ["'http:/127.0.0.1:18765/a/{x,y}?tenant=first'", "GET"],
  ["-X PATCH 'http:///127.0.0.1:18765/a/[1-2]'", "PATCH"],
  ["-T local.txt 'http:/127.0.0.1:18765/a/remote.txt'", null],
  ["-g -T local.txt 'http:///127.0.0.1:18765/a/[1-2]'", null],
])("omits URL conditions for a noncanonical cURL URL: %s", (args, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText(
      "Use http:// or https:// with a host to import URL conditions",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.queryByText("Query tenant")).toBeNull();
  const apply = screen.getByRole("button", { name: "Apply selected" });
  if (method) {
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  } else {
    expect(apply.disabled).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  }
});

it.each([
  ["-sgT local.txt 'http://127.0.0.1:18765/a\\[1-2]?tenant=first'", null],
  ["-g -X PATCH 'http://127.0.0.1:18765/a\\[1-2]'", "PATCH"],
  ['-sgT local.txt "http://127.0.0.1:18765/a\\[1-2]?tenant=first"', null],
  ['-g -X PATCH "http://127.0.0.1:18765/a\\[1-2]"', "PATCH"],
  ["'http://127.0.0.1:18765/orders/%2e/42'", "GET"],
])(
  "omits URL conditions when cURL URL spelling changes: %s",
  (args, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl ${args}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText(
        "URL conditions are unavailable when the browser changes the request path",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Request path")).toBeNull();
    expect(screen.queryByText("Request URI host")).toBeNull();
    expect(screen.queryByText("Query tenant")).toBeNull();
    const apply = screen.getByRole("button", { name: "Apply selected" });
    if (method) {
      fireEvent.click(apply);
      expect(onApply).toHaveBeenCalledWith([
        expect.objectContaining({
          paramType: "req_method",
          paramValue: method,
        }),
      ]);
    } else {
      expect(apply.disabled).toBe(true);
      expect(onApply).not.toHaveBeenCalled();
    }
  },
);

it.each(["LOCALHOST", "[0:0:0:0:0:0:0:1]", "localhost", "[::1]"])(
  "applies the exact path and selected query for a URL with host %s",
  (host) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    const sample = `curl 'http://${host}:18765/orders/42?tenant=gray'`;
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: sample },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    const query = screen.getByRole("checkbox", { name: "Query tenant" });
    expect(query.checked).toBe(false);
    const hostChanged = host === "LOCALHOST" || host === "[0:0:0:0:0:0:0:1]";
    if (hostChanged) {
      expect(screen.queryByText("Request URI host")).toBeNull();
      expect(
        screen.getByText(
          "The domain condition is unavailable when the browser changes the URL host",
        ),
      ).toBeTruthy();
    } else {
      expect(screen.getByText("Request URI host")).toBeTruthy();
      expect(
        screen.queryByText(
          "The domain condition is unavailable when the browser changes the URL host",
        ),
      ).toBeNull();
    }
    fireEvent.click(query);
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders/42" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      expect.objectContaining({
        paramType: "query",
        paramName: "tenant",
        paramValue: "gray",
      }),
    ]);
  },
);

it.each([
  ["-fsST local.txt 'https://api.example.com/a/{one,two}'", null],
  ["-T local.txt -X PATCH 'https://api.example.com/a/[1-2]/name'", "PATCH"],
  ["-g --no-globoff -X PATCH 'https://api.example.com/a/[1-2]'", "PATCH"],
  ["-X PATCH 'https://api.example.com/a?tenant={east,west}'", "PATCH"],
])("does not apply URL fields from a cURL URL glob: %s", (args, method) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("URL conditions are unavailable for cURL URL globs"),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.queryByText("Query tenant")).toBeNull();
  const apply = screen.getByRole("button", { name: "Apply selected" });
  if (method) {
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  } else {
    expect(apply.disabled).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  }
});

it.each([
  ["-g 'http://127.0.0.1:18765/a/[1-2]'", "GET"],
  ["--globoff -X PATCH 'http://127.0.0.1:18765/a/[1-2]'", "PATCH"],
  ["'http://[::1]:18765/a/[]'", "GET"],
])(
  "withholds an unescaped bracket path but keeps the method: %s",
  (args, method) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl ${args}` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "req_method", paramValue: method }),
    ]);
  },
);

it.each(["/orders/A|B", "/orders/50%off"])(
  "does not apply a raw upload path that is not a URI path: %s",
  (path) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `curl -fsST local.txt 'http://127.0.0.1:18765${path}'` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    const apply = screen.getByRole("button", { name: "Apply selected" });
    fireEvent.click(apply);
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.queryByText("Request path")).toBeNull();
    expect(
      screen.getByText(
        "cURL sends a path that cannot be represented as a URI without percent-encoding",
      ),
    ).toBeTruthy();
  },
);

it.each([
  [
    "--globoff -T local.txt 'https://api.example.com/a/%5B1-2%5D'",
    "/a/%5B1-2%5D",
  ],
  ["-fsSgT local.txt 'https://api.example.com/a/%5B1-2%5D'", "/a/%5B1-2%5D"],
  ["-sgT local.txt 'https://api.example.com/a%5C%5B1-2%5D'", "/a%5C%5B1-2%5D"],
  ['-sgT local.txt "https://api.example.com/a%5C%5B1-2%5D"', "/a%5C%5B1-2%5D"],
  ["-sg -T local.txt 'https://api.example.com/a/%5B1-2%5D'", "/a/%5B1-2%5D"],
  [
    "-T local.txt 'https://api.example.com/a/%7Bone,two%7D'",
    "/a/%7Bone,two%7D",
  ],
  ["-T local.txt 'https://[::1]/a/%5B%5D?names[]=one'", "/a/%5B%5D"],
  ["-T local.txt 'https://api.example.com/a/remote.txt'", "/a/remote.txt"],
  ["-fsST local.txt 'http://127.0.0.1:18765/orders/A%7CB'", "/orders/A%7CB"],
  [
    "-fsST local.txt 'http://127.0.0.1:18765/orders/50%25off'",
    "/orders/50%25off",
  ],
  [
    "-fsST local.txt 'http://127.0.0.1:18765/orders/sku-a.b_~!&()*+,;=:@'",
    "/orders/sku-a.b_~!&()*+,;=:@",
  ],
])("applies the literal upload path for cURL %s", (args, path) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `curl ${args}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.queryByText("URL conditions are unavailable for cURL URL globs"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: path }),
  ]);
});

it("does not apply a percent-encoded path for raw braces with --globoff", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value:
        "curl --globoff -T local.txt 'https://api.example.com/a/{one,two}'",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText(
      "URL conditions are unavailable when the browser changes the request path",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Request path")).toBeNull();
  expect(screen.getByRole("button", { name: "Apply selected" }).disabled).toBe(
    true,
  );
  expect(onApply).not.toHaveBeenCalled();
});

it("parses and reviews repeated values through the Semi modal controls", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: "curl 'https://api.example.com/orders/*?id=1&id=2'" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();
  const checkboxes = screen.getAllByRole("checkbox");
  expect(checkboxes.filter((item) => item.checked)).toHaveLength(2);
  fireEvent.click(screen.getByText("Query id"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({
      paramType: "uri",
      operator: "=",
      paramValue: "/orders/*",
    }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    expect.objectContaining({
      paramType: "query",
      paramName: "id",
      paramValue: "1",
    }),
  ]);
});

it.each([
  ["Api.Example.com:80", "Api.Example.com"],
  ["api.example.com:8443", "api.example.com"],
  ["api-dev.example.com:8443", "api-dev.example.com"],
  ["localhost:8443", "localhost"],
  ["api.example.com.:8443", "api.example.com."],
  ["127.0.0.1:8443", "127.0.0.1"],
  ["[FE80::1%25eth0]:8443", "[FE80::1%25eth0]"],
  ["[2001:db8::10%25eth_0]:445", "[2001:db8::10%25eth_0]"],
  ["[2001:db8::10%abcd0]:445", "[2001:db8::10%abcd0]"],
  ["[2001:db8::10%12]:445", "[2001:db8::10%12]"],
  ["[::ffff:192.0.2.128]:8443", "[::ffff:192.0.2.128]"],
  ["[::ffff:192.000.2.128]:8443", "[::ffff:192.000.2.128]"],
  ["[2001:0DB8:0:0:0:0:0:10]:8443", "[2001:0DB8:0:0:0:0:0:10]"],
  ["api.example.com:0", "api.example.com"],
  ["api.example.com:00065535", "api.example.com"],
  ["[2001:db8::10]:65535", "[2001:db8::10]"],
  ["[2001:db8::10]", "[2001:db8::10]"],
  ["api.example.com", "api.example.com"],
])("imports the domain condition for Host %s", (authority, host) => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: host,
    },
  ]);
});

it.each([
  ...[
    "api.example.com:65536",
    "[2001:db8::10]:65536",
    "api.example.com:123456789012345678901",
    "api.example.com:",
    "api.example.com:+8443",
    "api.example.com:-1",
    "api.example.com:443x",
    "[2001:db8::10]:8443:80",
  ].map((authority) => [authority, "has an invalid port"]),
  ["api_dev.example.com:8443", "is not a supported authority"],
  ["api.example-.com:8443", "is not a supported authority"],
  ["api.123:8443", "is not a supported authority"],
  ["256.0.0.1:8443", "is not a supported authority"],
  ["[db8:xyz]:8443", "is not a supported authority"],
  ["[2001:::db8]:8443", "is not a supported authority"],
  ["[2001:db8::10%eth_0]:445", "is not a supported authority"],
  ["[2001:db8::10%eth0]:445", "is not a supported authority"],
  ["[2001:db8::10%7]:445", "is not a supported authority"],
  ["api.example.com:8443:80", "is not a supported authority"],
  ["2001:db8::10", "is not a supported authority"],
  [":8443", "is not a supported authority"],
])(
  "warns and applies only path and method for Host %s",
  (authority, reason) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: `GET /orders HTTP/1.1\r\nHost: ${authority}\r\n\r\n` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));
    expect(
      screen.getByText(
        `The Host header ${reason}; no domain condition was generated`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Request URI host")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ]);
  },
);

it("warns and applies the explicit Host for an absolute request target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET https://api.example.com:8443/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(
    screen.getByText("The Host header differs from the request URL host"),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith(
    expect.arrayContaining([
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: "internal.example.com",
      },
    ]),
  );
});

it("does not change the Host fallback for an unparseable absolute target", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: {
      value: [
        "GET http://api.example.com:65536/orders HTTP/1.1",
        "Host: internal.example.com:8443",
      ].join("\r\n"),
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  expect(screen.getByText("The request URL cannot be parsed")).toBeTruthy();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: "internal.example.com:8443",
    },
  ]);
});

it("requires reparsing after the request sample changes", () => {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  const sample = screen.getByLabelText("Request sample");
  const parse = screen.getByRole("button", { name: "Parse" });
  const apply = screen.getByRole("button", { name: "Apply selected" });

  fireEvent.change(sample, {
    target: { value: "curl 'https://api.example.com/old?id=1&id=2'" },
  });
  fireEvent.click(parse);
  fireEvent.click(screen.getByText("Query id"));
  expect(apply.disabled).toBe(false);
  expect(screen.getByText("This sample is only partly supported")).toBeTruthy();

  fireEvent.change(sample, {
    target: { value: "curl -X POST https://api.example.com/new" },
  });
  fireEvent.click(apply);
  expect(onApply).not.toHaveBeenCalled();
  expect(apply.disabled).toBe(true);
  expect(screen.queryByText("This sample is only partly supported")).toBeNull();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);

  fireEvent.click(parse);
  fireEvent.click(apply);
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/new" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "POST" }),
  ]);
});

it.each([
  {
    scenario: "cURL with differently cased names",
    sample:
      "curl https://api.example.com/orders -H 'X-Version: v2' -H 'x-version: v3' -H 'X-Region: eu'",
    name: "X-Version",
    operator: "=",
    value: "v2",
    warnings: 1,
  },
  {
    scenario: "cURL with an omitted header before a value",
    sample:
      "curl https://api.example.com/orders -H 'X-Version:' -H 'x-version: v3' -H 'X-Region: eu'",
    name: "x-version",
    operator: "=",
    value: "v3",
    warnings: 0,
  },
  {
    scenario: "cURL with whitespace in an ordinary omitted header",
    sample:
      "curl https://api.example.com/orders -H 'X-Version: ' -H 'x-version: v3' -H 'X-Region: eu'",
    name: "x-version",
    operator: "=",
    value: "v3",
    warnings: 0,
  },
  {
    scenario: "cURL with an actual empty first value",
    sample:
      "curl https://api.example.com/orders -H 'X-Version;' -H 'x-version: v3' -H 'X-Region: eu'",
    name: "X-Version",
    operator: "isBlank",
    value: "",
    warnings: 1,
  },
  {
    scenario: "raw HTTP with an empty first value",
    sample: [
      "GET /orders HTTP/1.1",
      "Host: api.example.com",
      "X-Version:",
      "x-version: v3",
      "X-Region: eu",
    ].join("\r\n"),
    name: "X-Version",
    operator: "isBlank",
    value: "",
    warnings: 1,
  },
])("imports only the first header value for $scenario", (entry) => {
  const { sample, name, operator, value, warnings } = entry;
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: sample },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));

  const headerOptions = screen.getAllByText(/^Header X-/i);
  expect(headerOptions.map((item) => item.textContent)).toEqual([
    `Header ${name}`,
    "Header X-Region",
  ]);
  expect(screen.queryAllByText(/^Header "x-version" is repeated/)).toHaveLength(
    warnings,
  );
  expect(
    screen.getAllByRole("checkbox").filter((item) => item.checked),
  ).toHaveLength(2);

  headerOptions.forEach((item) => fireEvent.click(item));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    { paramType: "header", operator, paramName: name, paramValue: value },
    {
      paramType: "header",
      operator: "=",
      paramName: "X-Region",
      paramValue: "eu",
    },
  ]);
});

it.each([
  [
    "cURL",
    "curl https://api.example.com/orders -H 'X-Version: \u00a0' -H 'x-version: v3' -H 'X-Region: eu' -H 'x-region: caf\u00e9' -H 'Cookie: flavor=plain'",
  ],
  [
    "raw HTTP",
    [
      "GET /orders HTTP/1.1",
      "Host: api.example.com",
      "X-Version: \u00a0",
      "x-version: v3",
      "X-Region: eu",
      "x-region: caf\u00e9",
      "Cookie: flavor=plain",
    ].join("\r\n"),
  ],
])(
  "skips exact header conditions with a non-ASCII first value in %s",
  (_, sample) => {
    const onApply = jest.fn();
    render(
      <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Request sample"), {
      target: { value: sample },
    });
    fireEvent.click(screen.getByRole("button", { name: "Parse" }));

    expect(screen.queryByText(/^Header X-Version$/i)).toBeNull();
    expect(
      screen.getByText(
        'Header "x-version" has a non-ASCII first value. An exact header condition is unavailable.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByText(/^Header "x-region" has a non-ASCII first value/),
    ).toBeNull();

    fireEvent.click(screen.getByText("Request URI host"));
    fireEvent.click(screen.getByText("Header X-Region"));
    fireEvent.click(screen.getByText("Cookie flavor"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      expect.objectContaining({
        paramType: "domain",
        paramValue: "api.example.com",
      }),
      {
        paramType: "header",
        operator: "=",
        paramName: "X-Region",
        paramValue: "eu",
      },
      {
        paramType: "cookie",
        operator: "=",
        paramName: "flavor",
        paramValue: "plain",
      },
    ]);
  },
);

function parseSampleInDialog(sample) {
  const onApply = jest.fn();
  render(
    <ImportConditionsModal visible onApply={onApply} onCancel={jest.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Request sample"), {
    target: { value: sample },
  });
  fireEvent.click(screen.getByRole("button", { name: "Parse" }));
  return onApply;
}

it.each([
  [
    "raw origin-form HTTP",
    "GET /orders HTTP/1.1\r\nHost: caf\u00e9.example:8443\r\nX-Version: blue\r\n",
  ],
  [
    "raw absolute-form HTTP",
    "GET http://api.example.com/orders HTTP/1.1\r\nHost: caf\u00e9.example:8443\r\nX-Version: blue\r\n",
  ],
  [
    "raw HTTP with a later ASCII Host",
    "GET /orders HTTP/1.1\r\nHost: caf\u00e9.example:8443\r\nHost: api.example.com\r\nX-Version: blue\r\n",
  ],
  [
    "cURL",
    "curl https://api.example.com/orders -H 'Host: caf\u00e9.example:8443' -H 'X-Version: blue'",
  ],
])(
  "skips an exact domain condition with a non-ASCII Host in %s",
  (_, sample) => {
    const onApply = parseSampleInDialog(sample);
    expect(screen.queryByText("Request URI host")).toBeNull();
    expect(
      screen.getByText(
        "The Host header contains non-ASCII characters. An exact domain condition is unavailable.",
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByText("Header X-Version"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      {
        paramType: "header",
        operator: "=",
        paramName: "X-Version",
        paramValue: "blue",
      },
    ]);
  },
);

it("uses the first ASCII Host when a later raw Host is non-ASCII", () => {
  const onApply = parseSampleInDialog(
    "GET /orders HTTP/1.1\r\nHost: Api.Example.com\r\nhost: caf\u00e9.example\r\n",
  );
  expect(screen.getByText(/^Header "host" is repeated\./)).toBeTruthy();
  expect(screen.queryByText(/Host header contains non-ASCII/)).toBeNull();
  fireEvent.click(screen.getByText("Request URI host"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "domain",
      operator: "=",
      paramName: "/",
      paramValue: "Api.Example.com",
    },
  ]);
});

it.each([
  [
    "raw origin-form HTTP",
    "GET /orders HTTP/1.1\r\nHost:\r\nhost: api.example.com\r\n",
  ],
  [
    "raw absolute-form HTTP",
    "GET http://api.example.com/orders HTTP/1.1\r\nHost:\r\nhost: api.example.com\r\n",
  ],
  [
    "cURL with a semicolon",
    "curl http://api.example.com/orders -H 'Host;' -H 'host: api.example.com'",
  ],
  [
    "cURL with a literal space after the colon",
    "curl http://api.example.com/orders -H 'Host: ' -H 'host: Example.Com'",
  ],
  [
    "cURL with a tab after the colon",
    "curl http://api.example.com/orders -H 'Host:\t' -H 'host: Example.Com'",
  ],
  [
    "cURL with a mixed-case Host and space after the semicolon",
    "curl http://api.example.com/orders -H 'hOsT; ' -H 'host: Example.Com'",
  ],
  [
    "cURL with a tab after the semicolon",
    "curl http://api.example.com/orders -H 'Host;\t' -H 'host: Example.Com'",
  ],
])("an explicit empty first Host stays unavailable in %s", (_, sample) => {
  const onApply = parseSampleInDialog(sample);
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.getByText(/^The first Host header is empty/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
  ]);
});

it("omits the domain when cURL suppresses its only Host header", () => {
  parseSampleInDialog("curl http://api.example.com/orders -H 'Host:'");
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(
    screen.getByText(/^This cURL sample suppresses the Host header\./),
  ).toBeTruthy();
});

it.each(["", "-H 'Host: ' ", "-H 'Host:\t' ", "-H 'Host; ' "])(
  "allows a cURL Host provided after an omitted Host option (with %s)",
  (intermediate) => {
    const onApply = parseSampleInDialog(
      `curl http://api.example.com/orders -H 'Host:' ${intermediate}-H 'host: api.example.com'`,
    );
    expect(screen.queryByText(/^Header "host" is repeated\./)).toBeNull();
    fireEvent.click(screen.getByText("Request URI host"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: "api.example.com",
      },
    ]);
  },
);

it("keeps an empty cURL Host sent after an omitted Host option", () => {
  const onApply = parseSampleInDialog(
    "curl http://api.example.com/orders -H 'Host:' -H 'Host;' -H 'host: Example.Com'",
  );
  expect(screen.queryByText("Request URI host")).toBeNull();
  expect(screen.getByText(/^The first Host header is empty/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
  ]);
});

const cookieSample =
  "flavor=\u00a0; theme=dark; caf\u00e9=ignored; encoded=caf%C3%A9";

it.each([
  [
    "raw HTTP Cookie header",
    `GET /orders HTTP/1.1\r\nHost: api.example.com\r\nCookie: ${cookieSample}\r\n`,
  ],
  [
    "cURL Cookie header",
    `curl https://api.example.com/orders -H 'Cookie: ${cookieSample}'`,
  ],
  [
    "cURL cookie option",
    `curl https://api.example.com/orders -b '${cookieSample}'`,
  ],
])("skips only non-ASCII cookies in a %s", (_, sample) => {
  const onApply = parseSampleInDialog(sample);
  expect(screen.queryByText("Cookie flavor")).toBeNull();
  expect(screen.queryByText("Cookie caf\u00e9")).toBeNull();
  expect(screen.queryByText("Header Cookie")).toBeNull();
  expect(
    screen.getByText(
      "A cookie name or value contains non-ASCII characters. Its exact cookie condition is unavailable.",
    ),
  ).toBeTruthy();

  fireEvent.click(screen.getByText("Cookie theme"));
  fireEvent.click(screen.getByText("Cookie encoded"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "cookie",
      operator: "=",
      paramName: "theme",
      paramValue: "dark",
    },
    {
      paramType: "cookie",
      operator: "=",
      paramName: "encoded",
      paramValue: "caf%C3%A9",
    },
  ]);
});

it.each([
  ["cURL", "curl http://upstream.example/orders -H 'Host: Store.Example:8443'"],
  [
    "cURL with an omitted Host option before the transmitted override",
    "curl http://upstream.example/orders -H 'Host:' -H 'host: Store.Example'",
  ],
  [
    "raw absolute-form",
    "GET http://upstream.example/orders HTTP/1.1\r\nHost: Store.Example\r\n",
  ],
  [
    "raw absolute-form with a later non-ASCII Host",
    "GET http://upstream.example/orders HTTP/1.1\r\nHost: Store.Example\r\nhost: caf\u00e9.example\r\n",
  ],
])(
  "drafts the effective Host instead of the target host in %s",
  (_, sample) => {
    const onApply = parseSampleInDialog(sample);
    expect(screen.getByText(/^The Host header differs/)).toBeTruthy();
    fireEvent.click(screen.getByText("Request URI host"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: "Store.Example",
      },
    ]);
  },
);

it.each([
  [
    "raw origin-form with an empty first Host",
    "GET /orders HTTP/1.1\r\nHost:\r\nhost: Store.Example\r\n",
    /^The first Host header is empty/,
  ],
  [
    "raw absolute-form with no Host",
    "GET http://upstream.example/orders HTTP/1.1\r\nX-Region: eu\r\n",
    /^No Host header was found/,
  ],
  [
    "cURL with an invalid Host override",
    "curl http://upstream.example/orders -H 'Host: bad_host.example'",
    /^The Host override cannot be represented/,
  ],
  [
    "cURL with a digit-starting final DNS label",
    "curl http://upstream.example/orders -H 'Host: store.3corp:8443'",
    /^The Host override cannot be represented/,
  ],
  [
    "a raw absolute target with a digit-starting final DNS label and trailing dot",
    "GET http://upstream.example/orders HTTP/1.1\r\nHost: store.3corp.:8443\r\n",
    /^The Host override cannot be represented/,
  ],
])("warns and withholds a domain for %s", (_, sample, warning) => {
  const onApply = parseSampleInDialog(sample);
  expect(screen.getByText(warning)).toBeTruthy();
  expect(screen.queryByText("Request URI host")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
  ]);
});

it.each(["3store.example", "127.0.0.1"])(
  "keeps the valid explicit cURL Host %s with its port removed",
  (hostname) => {
    const onApply = parseSampleInDialog(
      `curl http://upstream.example/orders -H 'Host: ${hostname}:8443'`,
    );
    fireEvent.click(screen.getByText("Request URI host"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      {
        paramType: "domain",
        operator: "=",
        paramName: "/",
        paramValue: hostname,
      },
    ]);
  },
);

it.each([
  [
    "repeated raw Cookie headers",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime; theme=dark\r\ncookie: flavor=cola\r\n",
  ],
  [
    "repeated inline cURL cookie options",
    "curl http://upstream.example/orders -b 'flavor=lime' -b 'flavor=cola;theme=dark'",
  ],
])("drafts only the first same-name cookie in %s", (_, sample) => {
  const onApply = parseSampleInDialog(sample);
  expect(screen.getByText(/^Cookie "flavor" is repeated/)).toBeTruthy();
  fireEvent.click(screen.getByText("Cookie flavor"));
  fireEvent.click(screen.getByText("Cookie theme"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "cookie",
      operator: "=",
      paramName: "flavor",
      paramValue: "lime",
    },
    {
      paramType: "cookie",
      operator: "=",
      paramName: "theme",
      paramValue: "dark",
    },
  ]);
});

it.each([
  ["a replacement", "-H 'Cookie: flavor=lime'", true],
  ["an omission", "-H 'Cookie:'", false],
  ["an empty field", "-H 'Cookie;'", false],
  ["an omitted field with trailing colon whitespace", "-H 'Cookie: '", false],
  ["a semicolon followed by a space", "-H 'Cookie; '", false],
  ["a mixed-case semicolon followed by a tab", "-H 'cOoKiE;\t'", false],
  [
    "an omitted semicolon field before a replacement",
    "-H 'Cookie; ' -H 'Cookie: flavor=lime'",
    true,
  ],
  [
    "an omitted option before a replacement",
    "-H 'Cookie:' -H 'Cookie: flavor=lime'",
    true,
  ],
])("respects %s of the cURL Cookie header over -b", (_, flags, hasFlavor) => {
  const onApply = parseSampleInDialog(
    `curl http://upstream.example/orders ${flags} -b 'flavor=cola; theme=dark'`,
  );
  expect(screen.queryByText("Cookie theme")).toBeNull();
  if (hasFlavor) {
    fireEvent.click(screen.getByText("Cookie flavor"));
  } else {
    expect(screen.queryByText("Cookie flavor")).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ...(hasFlavor
      ? [
          {
            paramType: "cookie",
            operator: "=",
            paramName: "flavor",
            paramValue: "lime",
          },
        ]
      : []),
  ]);
});

it.each([
  ["without -H", "", false],
  ["with an ordinary header", "-H 'X-Version; ' -H 'x-version: v3' ", true],
  ["with whitespace before the semicolon", "-H 'Cookie ; ' ", false],
])("keeps inline cURL cookies %s", (_, flags, hasHeader) => {
  const onApply = parseSampleInDialog(
    `curl http://upstream.example/orders ${flags}-b 'flavor=cola; theme=dark'`,
  );
  if (hasHeader) fireEvent.click(screen.getByText("Header x-version"));
  fireEvent.click(screen.getByText("Cookie flavor"));
  fireEvent.click(screen.getByText("Cookie theme"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ...(hasHeader
      ? [
          {
            paramType: "header",
            operator: "=",
            paramName: "x-version",
            paramValue: "v3",
          },
        ]
      : []),
    {
      paramType: "cookie",
      operator: "=",
      paramName: "flavor",
      paramValue: "cola",
    },
    {
      paramType: "cookie",
      operator: "=",
      paramName: "theme",
      paramValue: "dark",
    },
  ]);
});

it("does not guess a duplicate cookie's value when the first pair is unsupported", () => {
  const onApply = parseSampleInDialog(
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=two words; flavor=lime; theme=dark\r\n",
  );
  expect(
    screen.getByText(/^Cookie "flavor" is repeated and its first value/),
  ).toBeTruthy();
  expect(screen.queryByText("Cookie flavor")).toBeNull();
  fireEvent.click(screen.getByText("Cookie theme"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "cookie",
      operator: "=",
      paramName: "theme",
      paramValue: "dark",
    },
  ]);
});

it.each([
  ["valueless token", "flavor", "=", "lime"],
  ["explicit empty value", "flavor=", "isBlank", ""],
])(
  "distinguishes a cookie %s from the following real value",
  (_, firstPair, operator, value) => {
    const onApply = parseSampleInDialog(
      `GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: ${firstPair}; flavor=lime; theme=dark\r\n`,
    );
    fireEvent.click(screen.getByText("Cookie flavor"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    expect(onApply).toHaveBeenCalledWith([
      expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
      expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
      { paramType: "cookie", operator, paramName: "flavor", paramValue: value },
    ]);
  },
);

it.each([
  [
    "raw HTTP with a space before the separator",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime ; flavor=cola; theme=dark\r\n",
    "cola",
  ],
  [
    "raw HTTP with a whitespace-only value",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor= ; flavor=cola; theme=dark\r\n",
    "cola",
  ],
  [
    "raw HTTP with a tab before the separator",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime\t; flavor=cola; theme=dark\r\n",
    "cola",
  ],
  [
    "a cURL inline Cookie value",
    "curl http://upstream.example/orders -b 'flavor=lime ; flavor=cola; theme=dark'",
    "cola",
  ],
  [
    "two inline cURL cookie options",
    "curl http://upstream.example/orders -b 'flavor=lime ' -b 'flavor=cola; theme=dark'",
    "cola",
  ],
  [
    "two cURL Cookie headers",
    "curl http://upstream.example/orders -H 'Cookie: flavor=lime ' -H 'Cookie: flavor=cola; theme=dark'",
    "lime",
  ],
  [
    "a separator followed by optional whitespace",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime; \tflavor=cola; theme=dark\r\n",
    "lime",
  ],
  [
    "an unsupported quoted value as the only remaining pair",
    'GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime ; flavor="cola"; theme=dark\r\n',
    null,
  ],
  [
    "an unsupported quoted value after a rejected pair",
    'GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime ; flavor="cola"; flavor=cherry; theme=dark\r\n',
    null,
  ],
  [
    "two pairs with whitespace before the separator",
    "GET /orders HTTP/1.1\r\nHost: Store.Example\r\nCookie: flavor=lime ; flavor=cola ; theme=dark\r\n",
    null,
  ],
])("uses a recognizable repeated cookie in %s", (_, sample, flavor) => {
  const onApply = parseSampleInDialog(sample);
  if (flavor === null) {
    expect(screen.queryByText("Cookie flavor")).toBeNull();
  } else {
    fireEvent.click(screen.getByText("Cookie flavor"));
  }
  fireEvent.click(screen.getByText("Cookie theme"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ...(flavor === null
      ? []
      : [
          {
            paramType: "cookie",
            operator: "=",
            paramName: "flavor",
            paramValue: flavor,
          },
        ]),
    {
      paramType: "cookie",
      operator: "=",
      paramName: "theme",
      paramValue: "dark",
    },
  ]);
});

it.each([
  [
    "with a trailing empty cookie-engine option",
    "-b 'flavor=lime ; flavor=cola ' -b ''",
    "cola",
  ],
  ["without an empty option", "-b 'flavor=lime ; flavor=cola '", "cola"],
  [
    "with a leading empty cookie-engine option",
    "-b '' -b 'flavor=lime ; flavor=cola '",
    "cola",
  ],
  [
    "with an empty option before a real additional value",
    "-b 'flavor=lime ; flavor=cola ' -b '' -b 'flavor=orange'",
    "orange",
  ],
  ["with an empty option only", "-b ''", null],
])("matches the cURL Cookie sent %s", (_, flags, flavor) => {
  const onApply = parseSampleInDialog(
    `curl http://upstream.example/orders ${flags}`,
  );
  if (flavor === null) {
    expect(screen.queryByText("Cookie flavor")).toBeNull();
  } else {
    fireEvent.click(screen.getByText("Cookie flavor"));
  }
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ...(flavor === null
      ? []
      : [
          {
            paramType: "cookie",
            operator: "=",
            paramName: "flavor",
            paramValue: flavor,
          },
        ]),
  ]);
});

it.each([
  [
    "a named file after inline cookies",
    "-b 'flavor=lime' --cookie cookies.txt",
  ],
  ["a whitespace file operand", "-b 'flavor=lime' -b ' '"],
  ["an @-prefixed filename", "-b @cookies.txt -b 'flavor=lime'"],
  ["stdin", "-b - -b 'flavor=lime'"],
  [
    "a file before a literal Cookie header",
    "-b cookies.txt -H 'Cookie: flavor=lime'",
  ],
  [
    "a file with a suppressed inline Cookie",
    "-b cookies.txt -b 'flavor=lime' -H 'Cookie:'",
  ],
])("does not guess cookie conditions from %s", (_, flags) => {
  const onApply = parseSampleInDialog(
    `curl http://upstream.example/orders ${flags} -H 'X-Version: v3'`,
  );
  expect(screen.queryByText("Cookie flavor")).toBeNull();
  expect(screen.queryByText(/^Header Cookie$/i)).toBeNull();
  expect(
    screen.getByText(
      /^Cookie conditions are unavailable with a cURL cookie file or stdin/,
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Header X-Version"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    {
      paramType: "header",
      operator: "=",
      paramName: "X-Version",
      paramValue: "v3",
    },
  ]);
});

it.each([
  ["a space that becomes interior", "-b 'flavor=lime ' -b 'theme=dark'", false],
  [
    "a normal pair before another argument",
    "-b 'flavor=lime' -b 'theme=dark'",
    true,
  ],
  [
    "an empty cookie-engine option after a normal terminal space",
    "-b 'theme=dark; flavor=lime ' -b ''",
    true,
  ],
])(
  "matches separate cURL inline cookie names with %s",
  (_, flags, hasFlavor) => {
    const onApply = parseSampleInDialog(
      `curl http://upstream.example/orders ${flags}`,
    );
    if (hasFlavor) {
      fireEvent.click(screen.getByText("Cookie flavor"));
    } else {
      expect(screen.queryByText("Cookie flavor")).toBeNull();
    }
    fireEvent.click(screen.getByText("Cookie theme"));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
    const [conditions] = onApply.mock.calls[0];
    expect(conditions).toHaveLength(hasFlavor ? 4 : 3);
    expect(conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
        expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
        expect.objectContaining({
          paramType: "cookie",
          paramName: "theme",
          paramValue: "dark",
        }),
        ...(hasFlavor
          ? [
              expect.objectContaining({
                paramType: "cookie",
                paramName: "flavor",
                paramValue: "lime",
              }),
            ]
          : []),
      ]),
    );
  },
);

it.each([
  [
    "a later repeated name",
    "-b '@flavor=lime; theme=dark' -b 'theme=light'",
    null,
  ],
  [
    "a literal separator after a trailing space",
    "-b 'flavor=lime ' -b '@test=x'",
    null,
  ],
  [
    "an explicit Cookie replacement",
    "-b '@flavor=lime; theme=dark' -b 'theme=light' -H 'Cookie: theme=gold'",
    "gold",
  ],
  [
    "an explicitly omitted Cookie",
    "-b '@flavor=lime; theme=dark' -b 'theme=light' -H 'Cookie; '",
    null,
  ],
  ["an @ inside a literal cookie value", "-b 'theme=@dark'", "@dark"],
])("does not guess cURL cookie values with %s", (scenario, flags, theme) => {
  const onApply = parseSampleInDialog(
    `curl http://upstream.example/orders ${flags} -H 'X-Version: v3'`,
  );
  expect(screen.queryByText("Cookie flavor")).toBeNull();
  if (theme === null) {
    expect(screen.queryByText("Cookie theme")).toBeNull();
  } else {
    fireEvent.click(screen.getByText("Cookie theme"));
  }
  if (
    scenario === "a later repeated name" ||
    scenario === "a literal separator after a trailing space"
  ) {
    expect(
      screen.getByText(
        /^Cookie conditions are unavailable with unsupported inline cURL cookies/,
      ),
    ).toBeTruthy();
  }
  if (theme === "gold") fireEvent.click(screen.getByText("Header Cookie"));
  fireEvent.click(screen.getByText("Header X-Version"));
  fireEvent.click(screen.getByRole("button", { name: "Apply selected" }));
  expect(onApply).toHaveBeenCalledWith([
    expect.objectContaining({ paramType: "uri", paramValue: "/orders" }),
    expect.objectContaining({ paramType: "req_method", paramValue: "GET" }),
    ...(theme === "gold"
      ? [
          {
            paramType: "header",
            operator: "=",
            paramName: "Cookie",
            paramValue: "theme=gold",
          },
        ]
      : []),
    {
      paramType: "header",
      operator: "=",
      paramName: "X-Version",
      paramValue: "v3",
    },
    ...(theme === null
      ? []
      : [
          {
            paramType: "cookie",
            operator: "=",
            paramName: "theme",
            paramValue: theme,
          },
        ]),
  ]);
});
