import type { LdcComponentDefs, LdcProject } from './generated.js';
import type { LoadedYamlBundle } from '../../adc/types/loader.js'

type LoadedLdcSchemaBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcCompDefsBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcProjectBundle = LoadedYamlBundle<LdcProject>;

export type { LoadedLdcCompDefsBundle, LoadedLdcProjectBundle };
