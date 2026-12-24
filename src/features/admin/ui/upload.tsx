"use client";

import { useId, useState } from "react";
import { post } from "@/shared/client/api";
import {
  maxUploadBytes,
  uploadTypes,
  type AdminSongDetail,
  type AssetKind,
  type BeginUpload,
} from "@/shared/contracts/admin";
import { Problem } from "./fields";
import { explain } from "./explain";

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Browsers disagree about the names of some types. */
function typeOf(file: File, kind: AssetKind) {
  const ending = file.name.split(".").pop()?.toLowerCase();
  if (kind === "instrumental" && ending === "webm") return "audio/webm";
  if (kind === "instrumental" && ending === "mp3") return "audio/mpeg";
  return file.type;
}

/** The length in milliseconds, or null when this browser cannot play it. */
function readDuration(file: File) {
  return new Promise<number | null>((resolve) => {
    const media = document.createElement("video");
    const address = URL.createObjectURL(file);
    const finish = (seconds: number) => {
      URL.revokeObjectURL(address);
      resolve(Number.isFinite(seconds) ? Math.round(seconds * 1000) : null);
    };
    media.preload = "metadata";
    media.onloadedmetadata = () => {
      if (Number.isFinite(media.duration)) return finish(media.duration);
      // Recordings without a length reveal it at their end.
      media.ondurationchange = () => finish(media.duration);
      media.currentTime = 1e7;
    };
    media.onerror = () => finish(NaN);
    media.src = address;
  });
}

/** Straight to storage, with a progress that fetch cannot report. */
function sendFile(
  url: string,
  file: File,
  type: string,
  onProgress: (share: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", type);
    request.upload.onprogress = ({ loaded, total }) =>
      onProgress(loaded / total);
    request.onload = () =>
      request.status < 300 ? resolve() : reject(new Error("Refused"));
    request.onerror = () => reject(new Error("Interrupted"));
    request.send(file);
  });
}

export function Upload({
  sourceId,
  kind,
  label,
  current,
  onChange,
}: {
  sourceId: string;
  kind: AssetKind;
  label: string;
  current?: { bytes: number };
  onChange: (song: AdminSongDetail) => void;
}) {
  const id = useId();
  const [share, setShare] = useState<number | null>(null);
  const [problem, setProblem] = useState("");

  async function upload(file: File) {
    setProblem("");
    const type = typeOf(file, kind);
    if (!Object.hasOwn(uploadTypes[kind], type)) {
      return setProblem("This kind of file does not fit here.");
    }
    if (file.size > maxUploadBytes) {
      return setProblem(
        `The file has ${megabytes(file.size)}. At most ${megabytes(maxUploadBytes)} are allowed.`,
      );
    }
    setShare(0);
    try {
      const isSong = kind === "video" || kind === "instrumental";
      const durationMs = isSong ? await readDuration(file) : null;
      if (isSong && (durationMs === null || durationMs < 1000)) {
        return setProblem("This browser cannot play the file.");
      }
      const { data } = await post<BeginUpload>("/admin/uploads", {
        sourceId,
        kind,
        mimeType: type,
        bytes: file.size,
      });
      await sendFile(data.url, file, type, setShare);
      const done = await post<AdminSongDetail>(
        `/admin/uploads/${data.uploadId}/complete`,
        { durationMs },
      );
      onChange(done.data);
    } catch (error) {
      setProblem(
        error instanceof Error && error.message === "Interrupted"
          ? "The upload was interrupted. Choose the file again."
          : explain(error),
      );
    } finally {
      setShare(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <p className="text-sm text-ulap">
        {current
          ? `Uploaded, ${megabytes(current.bytes)}. A new file replaces it.`
          : "Nothing uploaded yet."}
      </p>
      <input
        id={id}
        type="file"
        accept={Object.keys(uploadTypes[kind]).join(",")}
        disabled={share !== null}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Lets the same file be chosen again after a problem.
          event.target.value = "";
          if (file) void upload(file);
        }}
        className="min-h-12 file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-pane file:border file:border-line file:bg-gabi-raised file:px-5 file:font-semibold file:text-kapis"
      />
      {share !== null ? (
        <p role="status">Uploading, {Math.round(share * 100)}%</p>
      ) : null}
      <Problem>{problem}</Problem>
    </div>
  );
}
