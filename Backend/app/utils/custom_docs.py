from fastapi.openapi.docs import get_redoc_html

def get_attractive_redoc_html(openapi_url: str, title: str):
    html = f"""
    <!DOCTYPE html>
    <html>
    <head>
    <title>{title}</title>
    <!-- needed for adaptive design -->
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body {{
            margin: 0;
            padding: 0;
            font-family: 'Inter', sans-serif;
        }}
        redoc {{
            display: block;
        }}
    </style>
    </head>
    <body>
    <redoc spec-url="{openapi_url}" theme='
    {{
        "colors": {{
            "primary": {{
                "main": "#2563EB"
            }},
            "success": {{
                "main": "#10B981"
            }},
            "warning": {{
                "main": "#F59E0B"
            }},
            "error": {{
                "main": "#EF4444"
            }},
            "gray": {{
                "50": "#F9FAFB",
                "100": "#F3F4F6"
            }}
        }},
        "typography": {{
            "fontFamily": "Inter, sans-serif",
            "fontSize": "14px",
            "lineHeight": "1.5",
            "headings": {{
                "fontFamily": "Inter, sans-serif",
                "fontWeight": "600"
            }},
            "code": {{
                "fontFamily": "Menlo, Monaco, Consolas, \"Courier New\", monospace",
                "fontSize": "13px"
            }}
        }},
        "sidebar": {{
            "backgroundColor": "#111827",
            "textColor": "#F3F4F6",
            "width": "260px"
        }},
        "logo": {{
            "maxHeight": "100px"
        }},
        "rightPanel": {{
            "backgroundColor": "#1F2937",
            "textColor": "#F3F4F6",
            "width": "40%"
        }}
    }}
    '></redoc>
    <script src="https://cdn.jsdelivr.net/npm/redoc@latest/bundles/redoc.standalone.js"> </script>
    </body>
    </html>
    """
    return html
