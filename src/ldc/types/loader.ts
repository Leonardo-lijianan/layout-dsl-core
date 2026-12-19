import type { LdcComponentDefs, LdcDoc } from './generated.js';
import type { LoadedYamlBundle } from '../../adc/types/loader.js'

type LoadedLdcSchemaBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcCompDefsBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcDocBundle = LoadedYamlBundle<LdcDoc>;

export type { LoadedLdcCompDefsBundle, LoadedLdcDocBundle };
