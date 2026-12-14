export interface Location {
  id: string;
  name: string;
  imagePath?: string;
  description: string;
  atmosphere: string;
  visualTags: string[];
  connectedTo: string[];
}
