import ExpoModulesCore

public class TlonHoldMenuModule: Module {
    public func definition() -> ModuleDefinition {
        Name("TlonHoldMenu")

        View(TlonHoldMenuView.self) {
            Events("onSelect")

            Prop("items") { (view, items: [TlonHoldMenuItem]) in
                view.items = items
            }

            Prop("previewCornerRadius") { (view, radius: Double?) in
                view.previewCornerRadius = CGFloat(radius ?? 12)
            }
        }
    }
}

struct TlonHoldMenuItem: Record {
    @Field var key: String = ""
    @Field var title: String = ""
    @Field var systemImage: String? = nil
    @Field var destructive: Bool = false
}
