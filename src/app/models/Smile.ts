export interface SmileCategory {
  id: number;
  name: string;
  position: number;
}

export interface Smile {
  id: number;
  text_form: string;
  url: string;
  category: SmileCategory | null;
}

export interface SmileCategoryWithSmiles {
  id: number;
  name: string;
  smiles: Smile[];
}

/** version identifies this exact tree for the current user; the client caches the tree under it. */
export interface SmileTree {
  version: string;
  categories: SmileCategoryWithSmiles[];
  uploaded: Smile[];
}

/** The picker's sections in display order: admin categories, then the user's uploaded smiles. */
export interface SmileSections {
  categories: SmileCategoryWithSmiles[];
  uploaded: Smile[];
}

/** The user's smiles version after one of their own smile writes. */
export interface SmileVersion {
  version: string;
}

export type UploadedSmile = Smile & SmileVersion;
