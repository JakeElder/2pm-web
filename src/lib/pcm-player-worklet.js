class PCMPlayerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunks = [];
    this.offset = 0;
    this.startAt = undefined;
    this.port.onmessage = ({ data }) => {
      if (data.type === "samples") {
        this.chunks.push(new Float32Array(data.samples));
      } else if (data.type === "clear") {
        this.chunks = [];
        this.offset = 0;
        this.startAt = undefined;
      } else if (data.type === "start") {
        this.startAt = data.at;
      }
    };
  }

  process(_inputs, outputs) {
    const channels = outputs[0];
    if (!channels || this.startAt === undefined || currentTime < this.startAt) {
      return true;
    }

    let frame = 0;
    while (frame < channels[0].length && this.chunks.length > 0) {
      const chunk = this.chunks[0];
      const count = Math.min(
        channels[0].length - frame,
        chunk.length - this.offset,
      );
      for (const channel of channels) {
        channel.set(chunk.subarray(this.offset, this.offset + count), frame);
      }
      frame += count;
      this.offset += count;
      if (this.offset === chunk.length) {
        this.chunks.shift();
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm-player", PCMPlayerProcessor);
