const $ = (id) => document.getElementById(id);
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setStatus(message, isError = false) {
  $("status").textContent = message;
  $("status").className = isError ? "error" : "";
}

function loadVideo(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadedmetadata = () => resolve(video);
    video.onerror = () => {
      reject(
        new Error(
          "Your browser can’t read that video. Try an MP4 (H.264) or WebM file.",
        ),
      );
    };
    video.src = url;
  });
}

// The timeout prevents a stalled seek from blocking image generation indefinitely.
function seek(video, time) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", done);
      resolve();
    };
    const timer = setTimeout(done, 3000);

    video.addEventListener("seeked", done);
    video.currentTime = time;
  });
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const file = $("file").files[0];
  const width = Math.max(
    1,
    Math.min(8000, parseInt($("width").value, 10) || 1920),
  );
  if (!file) return;

  $("go").disabled = true;
  $("actions").classList.remove("on");
  setStatus("Loading video…");

  const url = URL.createObjectURL(file);

  try {
    const video = await loadVideo(url);
    const { duration, videoWidth, videoHeight } = video;
    if (!isFinite(duration) || duration <= 0) {
      throw new Error("Couldn’t read the length of this video.");
    }

    const interval = duration / width;
    const middleX = Math.floor(videoWidth / 2);
    const canvas = $("canvas");

    canvas.width = width;
    canvas.height = videoHeight;
    const context = canvas.getContext("2d");
    $("result").classList.add("on");

    for (let column = 0; column < width; column++) {
      const time = Math.min(column * interval, duration - 0.001);
      await seek(video, time);
      context.drawImage(
        video,
        middleX,
        0,
        1,
        videoHeight,
        column,
        0,
        1,
        videoHeight,
      );

      if (column % 10 === 0 || column === width - 1) {
        const progress = Math.round(((column + 1) / width) * 100);
        setStatus(`Building image… ${progress}%`);
        await nextTick();
      }
    }

    canvas.toBlob((blob) => {
      const link = $("download");
      if (link.dataset.url) URL.revokeObjectURL(link.dataset.url);

      link.dataset.url = URL.createObjectURL(blob);
      link.href = link.dataset.url;
      link.download = file.name.replace(/\.[^.]+$/, "") + ".png";
      $("actions").classList.add("on");
    }, "image/png");

    setStatus(
      `Done. ${width} × ${videoHeight} pixels, one column every ${interval.toFixed(3)} s.`,
    );
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    URL.revokeObjectURL(url);
    $("go").disabled = false;
  }
});
