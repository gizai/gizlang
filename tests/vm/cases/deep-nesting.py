# Source nested deeper than the parser goes is an error the program catches, not the end of the process.
for opened, closed in [("(", ")"), ("[", "]"), ("-", ""), ("not ", ""), ("lambda: ", "")]:
    try:
        eval(opened * 100000 + "1" + closed * 100000)
        print("ran")
    except Exception:
        print("refused", opened)
print(eval("(" * 50 + "1" + ")" * 50))
