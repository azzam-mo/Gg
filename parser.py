import sys
import pptx

def extract_text_from_pptx(filepath):
    """Extracts all text from a .pptx file."""
    try:
        prs = pptx.Presentation(filepath)
        text = []
        for slide in prs.slides:
            for shape in slide.shapes:
                if not shape.has_text_frame:
                    continue
                for paragraph in shape.text_frame.paragraphs:
                    for run in paragraph.runs:
                        text.append(run.text)
        return "\n".join(text)
    except Exception as e:
        print(f"Error processing PPTX file: {e}", file=sys.stderr)
        return ""

if __name__ == "__main__":
    if len(sys.argv) > 1:
        filepath = sys.argv[1]
        print(extract_text_from_pptx(filepath))
