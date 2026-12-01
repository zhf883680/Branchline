export type RefTreeLeaf<T> = {
  type: "leaf";
  name: string;
  data: T;
};

export type RefTreeFolder<T> = {
  type: "folder";
  name: string;
  path: string;
  children: RefTreeNode<T>[];
};

export type RefTreeNode<T> = RefTreeLeaf<T> | RefTreeFolder<T>;

export function buildRefTree<T extends { name: string }>(
  items: T[],
): RefTreeNode<T>[] {
  const roots: RefTreeNode<T>[] = [];

  for (const item of items) {
    const parts = item.name.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    let siblings = roots;
    let path = "";

    parts.forEach((part, index) => {
      path = path ? `${path}/${part}` : part;
      if (index === parts.length - 1) {
        siblings.push({ type: "leaf", name: part, data: item });
        return;
      }

      let folder = siblings.find(
        (node): node is RefTreeFolder<T> =>
          node.type === "folder" && node.name === part,
      );
      if (!folder) {
        folder = { type: "folder", name: part, path, children: [] };
        siblings.push(folder);
      }
      siblings = folder.children;
    });
  }

  sortNodes(roots);
  return roots;
}

function sortNodes<T>(nodes: RefTreeNode<T>[]): void {
  nodes.sort((left, right) => {
    if (left.type !== right.type) return left.type === "folder" ? -1 : 1;
    return left.name.localeCompare(right.name, "zh-CN");
  });
  for (const node of nodes) {
    if (node.type === "folder") sortNodes(node.children);
  }
}
