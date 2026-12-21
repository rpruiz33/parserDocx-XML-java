import '../estilos/FormFields.css'

/**
 * Etiqueta de campo editorial con chip visual de tag XML y descripción.
 */
export default function FieldLabel({ title, tag, hint, required }) {
  return (
    <div className="field-label-header">
      <span className="field-label-title">
        {title}
        {required && <span className="field-required">*</span>}
      </span>
      {tag && <code className="field-tag-badge">{tag}</code>}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

