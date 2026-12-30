export interface LanguageConfig {
  name: string;
  wasm: string;
  classNodes: string[];
  methodNodes: string[];
  fieldNodes: string[];
  extendsNodes?: string[];
  implementsNodes?: string[];
}

export const LANGUAGE_CONFIG: Record<string, LanguageConfig> = {
  js: { name: 'javascript', wasm: 'javascript', 
        classNodes: ['class_declaration', 'class'], 
        methodNodes: ['method_definition'], 
        fieldNodes: ['field_definition'],
        extendsNodes: ['class_heritage'] },
  jsx: { name: 'javascript', wasm: 'javascript', 
        classNodes: ['class_declaration', 'class'], 
        methodNodes: ['method_definition'], 
        fieldNodes: ['field_definition'],
        extendsNodes: ['class_heritage'] },
  ts: { name: 'typescript', wasm: 'typescript', 
        classNodes: ['class_declaration', 'abstract_class_declaration', 'interface_declaration', 'enum_declaration'], 
        methodNodes: ['method_definition', 'method_signature', 'abstract_method_signature'], 
        fieldNodes: ['public_field_definition', 'property_signature'],
        extendsNodes: ['extends_clause', 'extends_type_clause'],
        implementsNodes: ['implements_clause'] },
  tsx: { name: 'tsx', wasm: 'tsx', 
        classNodes: ['class_declaration', 'abstract_class_declaration', 'interface_declaration', 'enum_declaration'], 
        methodNodes: ['method_definition', 'method_signature', 'abstract_method_signature'], 
        fieldNodes: ['public_field_definition', 'property_signature'],
        extendsNodes: ['extends_clause', 'extends_type_clause'],
        implementsNodes: ['implements_clause'] },
  java: { name: 'java', wasm: 'java', 
          classNodes: ['class_declaration', 'interface_declaration', 'enum_declaration', 'record_declaration'], 
          methodNodes: ['method_declaration', 'constructor_declaration', 'compact_constructor_declaration'], 
          fieldNodes: ['field_declaration', 'constant_declaration'],
          extendsNodes: ['superclass', 'extends_interfaces'],
          implementsNodes: ['super_interfaces'] },
  py: { name: 'python', wasm: 'python', 
        classNodes: ['class_definition'], 
        methodNodes: ['function_definition'], 
        fieldNodes: ['assignment'],
        extendsNodes: ['argument_list'] },
  cpp: { name: 'cpp', wasm: 'cpp', 
         classNodes: ['class_specifier', 'struct_specifier'], 
         methodNodes: ['function_definition'], 
         fieldNodes: ['field_declaration', 'declaration'],
         extendsNodes: ['base_class_clause'] },
  cs: { name: 'c_sharp', wasm: 'c_sharp', 
         classNodes: ['class_declaration', 'struct_declaration', 'interface_declaration', 'enum_declaration'], 
         methodNodes: ['method_declaration', 'constructor_declaration'], 
         fieldNodes: ['field_declaration', 'event_field_declaration', 'property_declaration', 'enum_member_declaration'],
         extendsNodes: ['base_list'] },
};

// C/C++ 헤더는 C++ 설정을 함께 쓴다.
LANGUAGE_CONFIG.h = LANGUAGE_CONFIG.cpp;
LANGUAGE_CONFIG.hpp = LANGUAGE_CONFIG.cpp;
