interface RenderPackageFile {
  path: string;
  content: string | Uint8Array;
}

interface RenderPackageSource {
  fileName: string;
  source: string;
  files: readonly RenderPackageFile[];
}

interface RenderPackageManifest {
  crp_version: string;
  id: string;
  version: string;
  component: {
    type: string;
    version: number;
  };
  bindings: {
    props: string[];
    children?: boolean;
    slots: string[];
  };
  defaultVariant: string;
  variants: Record<
    string,
    {
      label: string;
      template: string;
      styles: string[];
    }
  >;
}

export type { RenderPackageFile, RenderPackageManifest, RenderPackageSource };
