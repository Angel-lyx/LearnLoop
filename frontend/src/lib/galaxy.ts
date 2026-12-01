/**
 * 星系布局：学科均匀分布在外圈，各自的资料与错题围绕它排成小环。
 *
 * 不用力导向：确定性布局既不会每次刷新都换位置，也不需要额外依赖，
 * 数据量小的时候观感反而更稳。
 */

export interface GalaxyNode {
  id: string;
  type: "subject" | "material" | "mistake";
  label: string;
  subject_id: number;
  size: number;
  color: string;
}

export interface GalaxyLink {
  source: string;
  target: string;
}

export interface Point {
  x: number;
  y: number;
}

export const GALAXY_WIDTH = 800;
export const GALAXY_HEIGHT = 520;

export function layout(nodes: GalaxyNode[]): Record<string, Point> {
  const centers = new Map<string, Point>();
  const subjects = nodes.filter((node) => node.type === "subject");
  const cx = GALAXY_WIDTH / 2;
  const cy = GALAXY_HEIGHT / 2;
  const radius = Math.min(GALAXY_WIDTH, GALAXY_HEIGHT) * 0.33;

  subjects.forEach((subject, index) => {
    const angle = (index / Math.max(subjects.length, 1)) * Math.PI * 2 - Math.PI / 2;
    centers.set(subject.id, {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    });
  });

  const satellites = new Map<string, GalaxyNode[]>();
  nodes
    .filter((node) => node.type !== "subject")
    .forEach((node) => {
      const list = satellites.get(`s${node.subject_id}`) ?? [];
      list.push(node);
      satellites.set(`s${node.subject_id}`, list);
    });

  satellites.forEach((children, subjectId) => {
    const center = centers.get(subjectId);
    if (!center) return;
    const orbit = 46 + Math.min(children.length, 8) * 4;

    children.forEach((child, index) => {
      const angle = (index / Math.max(children.length, 1)) * Math.PI * 2;
      centers.set(child.id, {
        x: center.x + Math.cos(angle) * orbit,
        y: center.y + Math.sin(angle) * orbit * 0.72,
      });
    });
  });

  return Object.fromEntries(centers);
}

export function positionsVisible(nodes: GalaxyNode[]): boolean {
  return nodes.length > 0;
}
