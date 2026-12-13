import { useCallback, useEffect, useState } from "react";
import Router from "next/router";
export async function api(path, method = "GET", payload) {
  const multipart =
    typeof FormData !== "undefined" && payload instanceof FormData;
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "x-sra-action": "1",
      ...(!multipart && payload ? { "Content-Type": "application/json" } : {}),
    },
    body:
      payload == null
        ? undefined
        : multipart
          ? payload
          : JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (
      response.status === 401 &&
      /^\/(hr|jobseeker)\//.test(location.pathname)
    )
      void Router.replace("/");
    throw new Error(
      Array.isArray(data.detail)
        ? data.detail
            .map((e) => e.loc.slice(1).join(" ") + " " + e.msg)
            .join(". ")
        : data.detail || "Request failed (" + response.status + ").",
    );
  }
  return data;
}
export function useData(path) {
  const [record, setRecord] = useState(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    if (!path) return;
    let current = true;
    api(path)
      .then((data) => {
        if (current) setRecord({ path, data });
      })
      .catch((e) => {
        if (current) setRecord({ path, error: e.message });
      });
    return () => {
      current = false;
    };
  }, [path, version]);
  return {
    ...(record?.path === path ? record : {}),
    refresh,
  };
}
export function useAction() {
  const [state, setState] = useState({ busy: false });
  async function run(work) {
    setState({ busy: true });
    try {
      const message = await work();
      setState({ busy: false, message });
    } catch (e) {
      setState({ busy: false, error: e.message });
    }
  }
  return { ...state, run };
}
export const human = (key) =>
  key
    .replaceAll("_", " ")
    .replace(/^./, (l) => l.toUpperCase())
    .replace(/\bcv\b/gi, "CV")
    .replace(/\bhr\b/gi, "HR")
    .replace(/\bml\b/gi, "ML")
    .replace(/\bai\b/gi, "AI");
export const splitList = (v) =>
  String(v || "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
