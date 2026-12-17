import { MIMEType } from "node:util";
import express, { type Request, type RequestHandler } from "express";
import { ApiError } from "./errorHandler.js";

const emptyBodies = new WeakSet<object>();
const parseJson = express.json({
    limit: "256kb",
    verify(request, _response, buffer) {
        if (buffer.length === 0) {
            emptyBodies.add(request);
        }
    },
});

function isUtf8Json(contentType: string | undefined) {
    try {
        const media = new MIMEType(contentType ?? "");
        const charset = media.params.get("charset")?.toLowerCase() ?? "utf-8";
        return media.essence === "application/json" && charset === "utf-8";
    } catch {
        return false;
    }
}

async function hasBody(request: Request) {
    if (!request.get("Transfer-Encoding")) {
        return Number(request.get("Content-Length") ?? "0") > 0;
    }

    // A chunked request can contain just the terminating chunk.
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        if (chunk.length > 0) {
            request.resume();
            return true;
        }
    }
    return false;
}

export const readJsonBody: RequestHandler = async (request, response, next) => {
    if (!isUtf8Json(request.get("Content-Type"))) {
        if (await hasBody(request)) {
            next(new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Yêu cầu phải dùng JSON UTF-8."));
            return;
        }
        next();
        return;
    }

    if (request.get("Content-Length") === "0" && !request.get("Transfer-Encoding")) {
        next();
        return;
    }

    parseJson(request, response, (error?: unknown) => {
        if (emptyBodies.delete(request)) {
            request.body = undefined;
        }
        next(error);
    });
};
