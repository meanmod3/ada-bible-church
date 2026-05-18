import type { QueueItem } from "./types.js";

export class CrawlQueue {
  private items: QueueItem[] = [];
  private visited = new Set<string>();
  private enqueued = new Set<string>();

  enqueue(item: QueueItem): boolean {
    if (this.enqueued.has(item.url)) return false;
    this.enqueued.add(item.url);
    this.items.push(item);
    return true;
  }

  dequeue(): QueueItem | undefined {
    return this.items.shift();
  }

  markVisited(url: string): void {
    this.visited.add(url);
  }

  hasVisited(url: string): boolean {
    return this.visited.has(url);
  }

  size(): number {
    return this.items.length;
  }

  visitedCount(): number {
    return this.visited.size;
  }
}
