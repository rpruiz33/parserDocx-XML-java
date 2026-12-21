import '../estilos/FormFields.css'

/**
 * Componente reutilizable para inputs que adaptan su ancho
 * automáticamente a la longitud de su texto y reciben clases CSS consistentes.
 */
export default function AutoInput({ value = '', placeholder = '', minChars = 10, type = 'text', onChange, className = '', ...props }) {
  const currentText = String(value || placeholder || '')
  const widthChars = Math.max(currentText.length + 2, minChars)

  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      className={`auto-input ${className}`.trim()}
      style={{
        width: `${widthChars}ch`,
        maxWidth: '100%',
        boxSizing: 'border-box',
      }}
      {...props}
    />
  )
}

